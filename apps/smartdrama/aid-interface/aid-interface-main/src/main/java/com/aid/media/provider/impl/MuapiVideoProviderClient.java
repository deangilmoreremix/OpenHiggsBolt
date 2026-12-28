package com.aid.media.provider.impl;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.media.dto.MediaVideoGenerateRequest;
import com.aid.media.provider.ProviderSubmitResult;
import com.aid.media.provider.ProviderTaskResult;
import com.aid.media.provider.VideoProviderClient;
import com.aid.muapi.Muapi;
import com.aid.muapi.MuapiApi;
import com.aid.muapi.MuapiCatalog;
import com.aid.muapi.MuapiTasks;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Video models on the user's MuAPI account: seedance-2-vip-image-to-video, kling-v2.1-master-i2v,
 * seedance-2-vip-omni-reference (multi-reference), sync-lipsync and ai-video-upscaler.
 */
@Component
@RequiredArgsConstructor
public class MuapiVideoProviderClient implements VideoProviderClient {
    private static final List<String> SEEDANCE_RATIOS = List.of("21:9", "16:9", "4:3", "1:1", "3:4", "9:16");
    private static final List<String> KLING_RATIOS = List.of("16:9", "9:16", "1:1");
    private static final String LIP_SYNC = "sync-lipsync";
    private static final String OMNI = "seedance-2-vip-omni-reference";
    private static final String UPSCALE = "ai-video-upscaler";
    private static final int OMNI_MAX_IMAGES = 9;
    private static final int OMNI_MAX_CLIPS = 3;
    /** Storyboard placeholders such as {@code @图片1[name]}; MuAPI expects {@code @image1}. */
    private static final Pattern PLACEHOLDER = Pattern.compile("@(图片|图|视频|音频)(\\d+)(\\[[^\\]]*])?");
    private final MuapiApi api;

    @Override
    public String protocol() {
        return Muapi.PROTOCOL_VIDEO;
    }

    @Override
    public boolean supportsProviderCode(String providerCode) {
        return Muapi.isMuapi(providerCode);
    }

    @Override
    public boolean supportsReferenceAudioInput() {
        return true;
    }

    @Override
    public void validateRequest(AiModelConfigVo config, MediaVideoGenerateRequest request) {
        // A quote runs before dubbing audio and reference videos are resolved.
        payload(config, request, false);
    }

    @Override
    public ProviderSubmitResult submit(AiModelConfigVo config, MediaVideoGenerateRequest request) {
        return MuapiTasks.submit(api, config, () -> payload(config, request, true));
    }

    @Override
    public ProviderTaskResult query(AiModelConfigVo config, String providerTaskId) {
        return MuapiTasks.query(api, config, providerTaskId);
    }

    private static Map<String, Object> payload(AiModelConfigVo config, MediaVideoGenerateRequest request,
                                               boolean submitting) {
        if (MuapiCatalog.has(config.getModelCode())) return catalog(config, request, submitting);
        String model = String.valueOf(config.getRealModelCode());
        if (LIP_SYNC.equals(model)) return lipSync(request, submitting);
        if (UPSCALE.equals(model)) return upscale(request, submitting);
        if (OMNI.equals(model)) return multiReference(config, request, submitting);
        return imageToVideo(config, request);
    }

    private static Map<String, Object> catalog(AiModelConfigVo config, MediaVideoGenerateRequest request,
                                               boolean submitting) {
        MuapiCatalog.Input input = new MuapiCatalog.Input();
        Map<String, Object> options = new LinkedHashMap<>();
        if (request.getOptions() != null) options.putAll(request.getOptions());
        if (request.getAudio() != null) options.put("audio", request.getAudio());
        if (request.getBgm() != null) options.put("bgm", request.getBgm());
        input.options = options;
        input.submitting = submitting;
        String mode = MuapiCatalog.model(config.getModelCode()).mode();
        boolean reference = "reference_to_video".equals(mode);
        input.prompt = reference && request.getPrompt() != null ? placeholders(request.getPrompt()) : request.getPrompt();
        input.duration = request.getDurationSeconds() != null ? request.getDurationSeconds()
                : config.getDefaultDurationSeconds();
        input.aspectRatio = request.getAspectRatio() != null && !request.getAspectRatio().isBlank()
                ? request.getAspectRatio() : config.getDefaultAspectRatio();
        Set<String> images = new LinkedHashSet<>();
        add(images, request.getImageUrl());
        add(images, options.get("referenceImages"));
        for (String key : new String[] {"lastFrameImageUrl", "endImageUrl", "end_image_url"}) {
            if (input.lastFrame == null && options.get(key) instanceof String url && !url.isBlank()) input.lastFrame = url.trim();
        }
        input.images = new ArrayList<>(images);
        Set<String> videos = new LinkedHashSet<>(videoUrls(request));
        add(videos, options.get("video_url"));
        input.videos = new ArrayList<>(videos);
        List<String> audios = new ArrayList<>();
        if (request.getReferenceAudios() != null) {
            request.getReferenceAudios().forEach(audio -> {
                if (audio != null && MuapiTasks.isUrl(audio.getSampleUrl())) audios.add(audio.getSampleUrl());
                else throw new ServiceException("参考音频不可用");
            });
        }
        if (options.get("audio_url") instanceof String url && !url.isBlank()) audios.add(url.trim());
        input.audios = audios;
        if (submitting && request.sourceVideoIds() != null && videos.size() < request.sourceVideoIds().size()) {
            throw new ServiceException("参考视频不可用");
        }
        return MuapiCatalog.payload(config.getModelCode(), input);
    }

    private static Map<String, Object> lipSync(MediaVideoGenerateRequest request, boolean submitting) {
        Map<String, Object> options = request.getOptions() == null ? Map.of() : request.getOptions();
        Map<String, Object> payload = new LinkedHashMap<>();
        for (String key : new String[] {"video_url", "audio_url"}) {
            String url = options.get(key) instanceof String value ? value.trim() : "";
            if (url.isEmpty() || submitting && !MuapiTasks.isUrl(url)) {
                throw new ServiceException("对口型需要视频和配音文件");
            }
            payload.put(key, url);
        }
        return payload;
    }

    private static Map<String, Object> upscale(MediaVideoGenerateRequest request, boolean submitting) {
        List<String> videos = videoUrls(request);
        int selected = request.sourceVideoIds() == null ? 0 : request.sourceVideoIds().size();
        if (videos.size() > 1 || Math.max(videos.size(), selected) < 1 || submitting && videos.isEmpty()) {
            throw new ServiceException("视频高清需要一个源视频");
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("video_url", videos.isEmpty() ? "" : videos.get(0));
        return payload;
    }

    private static Map<String, Object> multiReference(AiModelConfigVo config, MediaVideoGenerateRequest request,
                                                      boolean submitting) {
        if (request.getPrompt() == null || request.getPrompt().isBlank()) {
            throw new ServiceException("A video prompt is required");
        }
        Set<String> images = new LinkedHashSet<>();
        if (request.getOptions() != null) add(images, request.getOptions().get("referenceImages"));
        add(images, request.getImageUrl());
        List<String> videos = videoUrls(request);
        List<String> audios = new ArrayList<>();
        if (request.getReferenceAudios() != null) {
            request.getReferenceAudios().forEach(audio -> {
                if (audio != null && MuapiTasks.isUrl(audio.getSampleUrl())) audios.add(audio.getSampleUrl());
                else throw new ServiceException("参考音频不可用");
            });
        }
        if (images.isEmpty() && videos.isEmpty()
                && (request.sourceVideoIds() == null || request.sourceVideoIds().isEmpty())) {
            throw new ServiceException("该模型至少需要一张参考图或一个参考视频");
        }
        if (images.size() > OMNI_MAX_IMAGES) throw new ServiceException("参考图数量过多");
        if (videos.size() > OMNI_MAX_CLIPS) throw new ServiceException("参考视频数量超限");
        if (audios.size() > OMNI_MAX_CLIPS) throw new ServiceException("参考音频数量超限");
        if (submitting && request.sourceVideoIds() != null && videos.size() < request.sourceVideoIds().size()) {
            throw new ServiceException("参考视频不可用");
        }
        int duration = duration(config, request);
        if (duration < 4 || duration > 15) throw new ServiceException("该模型只能生成 4 至 15 秒视频");
        String ratio = ratio(config, request);
        if (!SEEDANCE_RATIOS.contains(ratio)) throw new ServiceException("不支持的画面比例");
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("prompt", placeholders(request.getPrompt()));
        payload.put("aspect_ratio", ratio);
        payload.put("duration", duration);
        if (!images.isEmpty()) payload.put("images_list", new ArrayList<>(images));
        if (!videos.isEmpty()) payload.put("video_files", videos);
        if (!audios.isEmpty()) payload.put("audio_files", audios);
        return payload;
    }

    static String placeholders(String prompt) {
        return PLACEHOLDER.matcher(prompt).replaceAll(match -> "@" + switch (match.group(1)) {
            case "视频" -> "video";
            case "音频" -> "audio";
            default -> "image";
        } + match.group(2));
    }

    private static List<String> videoUrls(MediaVideoGenerateRequest request) {
        Set<String> urls = new LinkedHashSet<>();
        if (request.getResolvedReferenceVideos() != null) {
            request.getResolvedReferenceVideos().forEach(video -> add(urls, video.getVideoUrl()));
        }
        if (request.getOptions() != null) add(urls, request.getOptions().get("referenceVideos"));
        return new ArrayList<>(urls);
    }

    private static int duration(AiModelConfigVo config, MediaVideoGenerateRequest request) {
        return request.getDurationSeconds() != null ? request.getDurationSeconds()
                : config.getDefaultDurationSeconds() != null ? config.getDefaultDurationSeconds() : 5;
    }

    private static String ratio(AiModelConfigVo config, MediaVideoGenerateRequest request) {
        String ratio = request.getAspectRatio();
        if ((ratio == null || ratio.isBlank()) && request.getOptions() != null) {
            Object value = request.getOptions().getOrDefault("aspect_ratio", request.getOptions().get("aspectRatio"));
            ratio = value == null ? null : value.toString();
        }
        if (ratio == null || ratio.isBlank()) ratio = config.getDefaultAspectRatio();
        return ratio == null || ratio.isBlank() ? "16:9" : ratio;
    }

    private static Map<String, Object> imageToVideo(AiModelConfigVo config, MediaVideoGenerateRequest request) {
        boolean kling = String.valueOf(config.getRealModelCode()).startsWith("kling");
        if (request.getPrompt() == null || request.getPrompt().isBlank()) {
            throw new ServiceException("A video prompt is required");
        }
        if (request.getReferenceAudios() != null && !request.getReferenceAudios().isEmpty()
                || request.sourceVideoIds() != null && !request.sourceVideoIds().isEmpty()) {
            throw new ServiceException("该模型不支持参考音频或视频");
        }
        Set<String> images = new LinkedHashSet<>();
        add(images, request.getImageUrl());
        String lastFrame = null;
        if (request.getOptions() != null) {
            add(images, request.getOptions().get("referenceImages"));
            for (String key : new String[] {"lastFrameImageUrl", "endImageUrl", "end_image_url"}) {
                Object value = request.getOptions().get(key);
                if (lastFrame == null && value instanceof String url && !url.isBlank()) lastFrame = url.trim();
            }
        }
        if (images.isEmpty()) throw new ServiceException("该模型需要首帧图片");
        add(images, lastFrame);
        if (images.size() > (kling ? 1 : 2)) {
            throw new ServiceException(kling ? "该模型只支持首帧图片"
                    : "该模型只支持首帧和尾帧图片");
        }
        int duration = duration(config, request);
        if (kling ? duration != 5 && duration != 10 : duration < 4 || duration > 15) {
            throw new ServiceException(kling ? "该模型只能生成 5 秒或 10 秒视频"
                    : "该模型只能生成 4 至 15 秒视频");
        }
        String ratio = ratio(config, request);
        if (!(kling ? KLING_RATIOS : SEEDANCE_RATIOS).contains(ratio)) {
            throw new ServiceException("不支持的画面比例");
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("prompt", request.getPrompt());
        payload.put("aspect_ratio", ratio);
        payload.put("duration", duration);
        if (kling) payload.put("image_url", images.iterator().next());
        else payload.put("images_list", new ArrayList<>(images));
        return payload;
    }

    private static void add(Set<String> target, Object value) {
        if (value instanceof String url && !url.isBlank()) target.add(url.trim());
        else if (value instanceof Iterable<?> items) items.forEach(item -> add(target, item));
    }
}
