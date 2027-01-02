package com.aid.framework.web.i18n;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.aid.common.annotation.DisplayText;
import com.fasterxml.jackson.core.JsonGenerator;
import com.fasterxml.jackson.databind.BeanProperty;
import com.fasterxml.jackson.databind.JsonSerializer;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializerProvider;
import com.fasterxml.jackson.databind.ser.ContextualSerializer;
import com.fasterxml.jackson.databind.module.SimpleModule;
import com.fasterxml.jackson.databind.ser.std.StdScalarSerializer;

/**
 * English display text for the Chinese the Java code keeps (i18n/messages-en.tsv).
 * Applied only to what is written to the browser, so code that matches on the
 * original text, stored JSON and provider requests are unaffected.
 */
public final class EnglishText
{
    /** JSON properties whose value is shown to people. Anything else is data and is left alone. */
    private static final Set<String> DISPLAY_FIELDS = Set.of("msg", "message", "errorMsg", "errorMessage",
            "errorDetail", "failReason", "failureReason", "failMsg", "statusText", "statusDesc", "statusName",
            "stageName", "stageLabel", "stepTitle", "label", "categoryLabel", "typeName", "typeLabel", "modeName",
            "displayName", "desc", "description", "tip", "tips", "hint", "warning", "warnings", "reason",
            "safeSummary", "userMessage", "title", "columnLabel", "unit", "unitLabel", "billingModeName",
            "actionName", "actionLabel", "skuName", "automaticTextFailure", "safeMessage", "planningUnavailableReason",
            "executionUnavailableReason", "engineUnavailableReason", "renewBlockReason", "executionSummary",
            "recommendedDurationDescription");

    /**
     * Outside the response message, a {} entry needs this much fixed text before it applies: a short one
     * such as "缺少{}" could otherwise rewrite something a person or a model wrote.
     */
    private static final int FIELD_TEMPLATE_MIN = 6;

    private static final Pattern HAN = Pattern.compile("\\p{IsHan}");
    private static final Map<String, String> EXACT = new HashMap<>();
    /** Entries containing {} placeholders, most specific (longest fixed text) first. */
    private static final List<Template> TEMPLATES = new ArrayList<>();

    static
    {
        List<String[]> templates = new ArrayList<>();
        try (InputStream in = EnglishText.class.getResourceAsStream("/i18n/messages-en.tsv");
             BufferedReader reader = new BufferedReader(new InputStreamReader(in, StandardCharsets.UTF_8)))
        {
            String line;
            while ((line = reader.readLine()) != null)
            {
                int tab = line.indexOf('\t');
                if (tab < 0)
                {
                    continue;
                }
                String source = line.substring(0, tab);
                String target = line.substring(tab + 1);
                if (source.contains("{}") || source.contains("{#}"))
                {
                    templates.add(new String[] {source, target});
                }
                else
                {
                    EXACT.put(source, target);
                }
            }
        }
        catch (IOException e)
        {
            throw new UncheckedIOException(e);
        }
        templates.sort(Comparator.comparingInt((String[] entry) -> entry[0].replace("{}", "").replace("{#}", "").length()).reversed());
        for (String[] entry : templates)
        {
            StringBuilder regex = new StringBuilder();
            // {#} stands for numbers only, so such an entry is safe in any field however short it is.
            boolean numeric = entry[0].contains("{#}");
            String source = entry[0].replace("{#}", "{}");
            String[] parts = source.split("\\{\\}", -1);
            for (int i = 0; i < parts.length; i++)
            {
                if (i > 0)
                {
                    regex.append(numeric ? "([\\d.]+)" : "(.*?)");
                }
                if (!parts[i].isEmpty())
                {
                    regex.append(Pattern.quote(parts[i]));
                }
            }
            TEMPLATES.add(new Template(Pattern.compile(regex.toString(), Pattern.DOTALL),
                    entry[1].replace("{#}", "{}"), source.replace("{}", "").length(), numeric));
        }
    }

    private record Template(Pattern pattern, String english, int fixed, boolean numeric)
    {
    }

    private EnglishText()
    {
    }

    /** The English text, or the input unchanged when there is no entry for it. */
    public static String translate(String message)
    {
        return translate(message, 0);
    }

    private static String translate(String message, int minFixed)
    {
        if (message == null || !hasChinese(message))
        {
            return message;
        }
        String exact = EXACT.get(message);
        if (exact != null)
        {
            return exact;
        }
        for (Template template : TEMPLATES)
        {
            if (template.fixed() < minFixed && !template.numeric())
            {
                continue;
            }
            Matcher matcher = template.pattern().matcher(message);
            if (matcher.matches())
            {
                String[] parts = template.english().split("\\{\\}", -1);
                StringBuilder result = new StringBuilder(parts[0]);
                for (int i = 1; i < parts.length; i++)
                {
                    // The filled-in value may itself be a known word, such as a field name.
                    result.append(translate(matcher.group(i))).append(parts[i]);
                }
                return result.toString();
            }
        }
        return message;
    }

    /** A stored or generated title with no Chinese in it takes an ASCII colon. */
    public static String englishColon(String title)
    {
        return title == null || hasChinese(title) ? title : title.replaceAll("：\\s*", ": ");
    }

    public static boolean hasChinese(String text)
    {
        return HAN.matcher(text).find();
    }

    /** A copy of the mapper that writes display properties in English. */
    public static ObjectMapper translating(ObjectMapper mapper)
    {
        SimpleModule module = new SimpleModule("english-display-text");
        module.addSerializer(String.class, new DisplayStringSerializer());
        return mapper.copy().registerModule(module);
    }

    private static final class DisplayStringSerializer extends StdScalarSerializer<String>
            implements ContextualSerializer
    {
        /** Set for a property marked with {@link DisplayText}, whatever its name. */
        private final boolean marked;

        private DisplayStringSerializer()
        {
            this(false);
        }

        private DisplayStringSerializer(boolean marked)
        {
            super(String.class, false);
            this.marked = marked;
        }

        @Override
        public JsonSerializer<?> createContextual(SerializerProvider provider, BeanProperty property)
        {
            boolean display = property != null && property.getAnnotation(DisplayText.class) != null;
            return display == marked ? this : new DisplayStringSerializer(display);
        }

        @Override
        public void serialize(String value, JsonGenerator gen, SerializerProvider provider) throws IOException
        {
            String field = gen.getOutputContext().getCurrentName();
            // Items of an array take the name of the property that holds the array.
            if (field == null && gen.getOutputContext().getParent() != null)
            {
                field = gen.getOutputContext().getParent().getCurrentName();
            }
            String text = marked || field != null && DISPLAY_FIELDS.contains(field) ? translate(value, "msg".equals(field) ? 0 : FIELD_TEMPLATE_MIN) : value;
            gen.writeString(field != null && (field.equals("title") || field.endsWith("Title")) ? englishColon(text) : text);
        }
    }
}
