package com.aid.storyboard.video.impl;

import com.aid.domain.vo.AiModelConfigVo;
import com.aid.muapi.Muapi;
import com.aid.storyboard.video.AbstractVideoReferenceStrategy;
import com.aid.storyboard.video.ResolvedReference;
import com.aid.storyboard.video.VideoReferenceContext;
import com.aid.storyboard.video.VideoReferencePlan;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.List;

/** MuAPI omni-reference takes every referenced picture, numbered in the order sent. */
@Component
public class MuapiOmniReferenceStrategy extends AbstractVideoReferenceStrategy {
    @Override
    public boolean supportsModelConfig(AiModelConfigVo model) {
        return model != null && Muapi.isMuapi(model.getProviderCode())
                && String.valueOf(model.getRealModelCode()).endsWith("omni-reference");
    }

    @Override
    public VideoReferencePlan assemble(VideoReferenceContext context) {
        List<ResolvedReference> references = takeRefs(context.getReferences(), context.getMaxReferenceImages());
        List<String> urls = new ArrayList<>(references.stream().map(ResolvedReference::getUrl).toList());
        String base = context.getBaseImageUrl();
        // There is no first-frame slot; a chosen base picture goes last so the prompt's numbers stay valid.
        if (base != null && !base.isBlank() && !urls.contains(base)) urls.add(base);
        String prompt = composePrompt(remapPromptForPicked(context.getVideoPrompt(), references),
                buildReferenceLegend(references), context.getUserInputText());
        return VideoReferencePlan.of(prompt, urls, null);
    }
}
