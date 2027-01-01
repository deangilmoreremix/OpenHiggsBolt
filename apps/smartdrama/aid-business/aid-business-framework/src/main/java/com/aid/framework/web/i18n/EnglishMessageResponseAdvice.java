package com.aid.framework.web.i18n;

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
    /**
     * The response message in English. A message with no translation is replaced by a
     * general one, so Chinese never reaches the screen.
     */
    static String translate(String message, boolean success)
    {
        String english = EnglishText.translate(message);
        if (english == null || !english.equals(message) || !EnglishText.hasChinese(english))
        {
            return english;
        }
        return success ? "Done" : "Something went wrong. Please try again.";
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
            result.put(AjaxResult.MSG_TAG,
                    translate(msg, Integer.valueOf(200).equals(result.get(AjaxResult.CODE_TAG))));
        }
        else if (body instanceof R<?> r)
        {
            r.setMsg(translate(r.getMsg(), r.getCode() == 200));
        }
        else if (body instanceof TableDataInfo table)
        {
            table.setMsg(translate(table.getMsg(), table.getCode() == 200));
        }
        return body;
    }
}
