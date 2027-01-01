package com.aid.framework.web.i18n;

import java.util.List;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.converter.HttpMessageConverter;
import org.springframework.http.converter.json.MappingJackson2HttpMessageConverter;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** Display properties in JSON responses and event streams go out in English. */
@Configuration
public class EnglishDisplayConfig implements WebMvcConfigurer
{
    @Override
    public void extendMessageConverters(List<HttpMessageConverter<?>> converters)
    {
        for (HttpMessageConverter<?> converter : converters)
        {
            if (converter instanceof MappingJackson2HttpMessageConverter jackson)
            {
                jackson.setObjectMapper(EnglishText.translating(jackson.getObjectMapper()));
            }
        }
    }
}
