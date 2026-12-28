package com.aid.framework.web.i18n;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.core.MethodParameter;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.http.server.ServerHttpResponse;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.servlet.mvc.method.annotation.ResponseBodyAdvice;

import com.aid.common.core.domain.AjaxResult;
import com.aid.common.core.domain.R;
import com.aid.common.core.page.TableDataInfo;

/**
 * Translates the outgoing response message to English. Java code keeps the original
 * Chinese text, so code that matches on messages is unaffected. Runs before the
 * encryption advice. Messages missing from i18n/messages-en.tsv are sent unchanged.
 */
@ControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
public class EnglishMessageResponseAdvice implements ResponseBodyAdvice<Object>
{
    private static final Map<String, String> EXACT = new HashMap<>();
    /** Entries containing {} placeholders. */
    private static final List<Map.Entry<Pattern, String>> TEMPLATES = new ArrayList<>();

    static
    {
        try (InputStream in = EnglishMessageResponseAdvice.class.getResourceAsStream("/i18n/messages-en.tsv");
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
                if (source.contains("{}"))
                {
                    StringBuilder regex = new StringBuilder();
                    for (String part : source.split("\\{\\}", -1))
                    {
                        if (regex.length() > 0)
                        {
                            regex.append("(.*?)");
                        }
                        regex.append(Pattern.quote(part));
                    }
                    TEMPLATES.add(Map.entry(Pattern.compile(regex.toString()), target));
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
    }

    static String translate(String message)
    {
        if (message == null)
        {
            return null;
        }
        String exact = EXACT.get(message);
        if (exact != null)
        {
            return exact;
        }
        for (Map.Entry<Pattern, String> template : TEMPLATES)
        {
            Matcher matcher = template.getKey().matcher(message);
            if (matcher.matches())
            {
                String[] parts = template.getValue().split("\\{\\}", -1);
                StringBuilder result = new StringBuilder(parts[0]);
                for (int i = 1; i < parts.length; i++)
                {
                    result.append(matcher.group(i)).append(parts[i]);
                }
                return result.toString();
            }
        }
        return message;
    }

    @Override
    public boolean supports(MethodParameter returnType, Class<? extends HttpMessageConverter<?>> converterType)
    {
        return true;
    }

    @Override
    public Object beforeBodyWrite(Object body, MethodParameter returnType, MediaType contentType,
            Class<? extends HttpMessageConverter<?>> converterType, ServerHttpRequest request,
            ServerHttpResponse response)
    {
        if (body instanceof AjaxResult result && result.get(AjaxResult.MSG_TAG) instanceof String msg)
        {
            result.put(AjaxResult.MSG_TAG, translate(msg));
        }
        else if (body instanceof R<?> r)
        {
            r.setMsg(translate(r.getMsg()));
        }
        else if (body instanceof TableDataInfo table)
        {
            table.setMsg(translate(table.getMsg()));
        }
        return body;
    }
}
