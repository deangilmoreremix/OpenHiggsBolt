package com.aid.prompt.service.impl;

import java.lang.reflect.Field;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;

import org.springframework.stereotype.Service;

import com.aid.prompt.constant.EnumDictRegistry;
import com.aid.prompt.dto.EnumDictListRequest;
import com.aid.prompt.service.IEnumDictService;
import com.aid.prompt.vo.EnumDictGroupVO;
import com.aid.prompt.vo.EnumDictItemVO;
import com.aid.common.exception.ServiceException;

import cn.hutool.core.collection.CollectionUtil;
import cn.hutool.core.util.StrUtil;
import lombok.extern.slf4j.Slf4j;

/**
 * 枚举字典 Service 实现
 *
 * @author 视觉AID
 */
@Slf4j
@Service
public class EnumDictServiceImpl implements IEnumDictService {

    /** 界面显示用的英文；value 不变，代码仍按 value 匹配。 */
    private static final Map<String, String> ENGLISH = Map.ofEntries(
            Map.entry("横屏", "Landscape"),
            Map.entry("竖屏", "Portrait"),
            Map.entry("方形", "Square"),
            Map.entry("传统屏", "Classic"),
            Map.entry("竖版传统", "Classic portrait"),
            Map.entry("经典横屏", "Photo landscape"),
            Map.entry("经典竖屏", "Photo portrait"),
            Map.entry("超宽屏", "Ultrawide"),
            Map.entry("超长竖屏", "Tall portrait"),
            Map.entry("宽银幕", "Widescreen"),
            Map.entry("长竖屏", "Long portrait"),
            Map.entry("社交媒体竖版", "Social portrait"),
            Map.entry("社交媒体横版", "Social landscape"),
            Map.entry("手动填写", "Entered manually"),
            Map.entry("单集提取", "From one episode"),
            Map.entry("全集全局提取", "From all episodes"),
            Map.entry("风格", "Style"),
            Map.entry("场景", "Scene"),
            Map.entry("角色", "Character"),
            Map.entry("道具", "Prop"),
            Map.entry("文件", "File"),
            Map.entry("姿势", "Pose"),
            Map.entry("特效", "Effect"),
            Map.entry("表情", "Expression"),
            Map.entry("AI文字配音", "AI voice-over"),
            Map.entry("用户上传", "Your upload"),
            Map.entry("正常/启用", "Enabled"),
            Map.entry("停用/禁用", "Disabled"),
            Map.entry("否", "No"),
            Map.entry("是", "Yes"),
            Map.entry("图生视频", "Image to video"),
            Map.entry("多参生视频", "Multi-reference video"),
            Map.entry("专业版", "Pro"),
            Map.entry("自动宫格模式", "Auto grid"),
            Map.entry("剧集默认", "Series default"),
            Map.entry("项目配置", "Project setup"),
            Map.entry("剧本创作", "Script"),
            Map.entry("素材准备", "Assets"),
            Map.entry("分镜设计", "Storyboard"),
            Map.entry("视频生成", "Video"),
            Map.entry("音画同步", "Audio sync"),
            Map.entry("成品预览", "Preview"),
            Map.entry("草稿", "Draft"),
            Map.entry("制作中", "In production"),
            Map.entry("完成未审核", "Finished, not reviewed"),
            Map.entry("审核中", "In review"),
            Map.entry("审核通过", "Approved"),
            Map.entry("审核失败", "Rejected"),
            Map.entry("完成未提交", "Finished, not submitted"),
            Map.entry("经济模式", "Economy"),
            Map.entry("性能模式", "Performance"),
            Map.entry("资产表", "Assets"),
            Map.entry("抽卡记录表", "Generation history"),
            Map.entry("单图", "Single image"),
            Map.entry("九宫格", "9-grid"),
            Map.entry("多参视频", "Multi-reference video"),
            Map.entry("首尾视频", "First and last frame video"),
            Map.entry("上传视频", "Uploaded video"),
            Map.entry("配音合成视频", "Dubbed video"),
            Map.entry("文本大模型", "Text model"),
            Map.entry("文生图", "Text to image"),
            Map.entry("图生图", "Image to image"),
            Map.entry("图片编辑", "Image editing"),
            Map.entry("图片高清", "Image upscale"),
            Map.entry("文生视频", "Text to video"),
            Map.entry("视频生视频", "Video to video"),
            Map.entry("音频", "Audio"),
            Map.entry("图片", "Image"),
            Map.entry("视频", "Video"),
            Map.entry("生图", "Image generation"),
            Map.entry("生视频", "Video generation"),
            Map.entry("配音", "Voice-over"),
            Map.entry("资产", "Asset"),
            Map.entry("分镜", "Storyboard"),
            Map.entry("剧集", "Series"),
            Map.entry("电影", "Film"),
            Map.entry("视频风格", "Video style"),
            Map.entry("镜头语言", "Camera language"),
            Map.entry("主体描述", "Subject description"),
            Map.entry("使用", "In use"),
            Map.entry("历史版本", "Earlier version"),
            Map.entry("剧情演绎", "Drama"),
            Map.entry("真人解说漫", "Narrated comic"),
            Map.entry("节奏紧凑、信息密度高", "Sparse/tight pacing"),
            Map.entry("默认拆分粒度", "Default"),
            Map.entry("重点戏份、情绪高潮、慢节奏", "Dense/key scene"),
            Map.entry("自定义", "Custom"),
            Map.entry("AI生成", "AI generated"),
            Map.entry("官方预设", "Official preset"));

    @Override
    public List<EnumDictGroupVO> listEnums(EnumDictListRequest request) {
        if (Objects.isNull(request) || CollectionUtil.isEmpty(request.getEnumTypes())) {
            log.error("枚举字典查询入参为空");
            throw new ServiceException("类型不能为空");
        }

        // 去重保留顺序
        Set<String> types = new LinkedHashSet<>();
        for (String t : request.getEnumTypes()) {
            if (StrUtil.isNotBlank(t)) {
                types.add(t);
            }
        }

        // 白名单严格校验（严格大小写）
        for (String type : types) {
            if (!EnumDictRegistry.contains(type)) {
                log.error("枚举字典类型非法: {}", type);
                throw new ServiceException("类型错误");
            }
        }

        List<EnumDictGroupVO> result = new ArrayList<>(types.size());
        for (String type : types) {
            EnumDictRegistry.Entry entry = EnumDictRegistry.get(type);
            result.add(EnumDictGroupVO.builder()
                    .enumType(type)
                    .items(toItems(entry.getClazz()))
                    .build());
        }
        return result;
    }

    /** 使用反射读取枚举的 value / desc 字段 */
    private List<EnumDictItemVO> toItems(Class<? extends Enum<?>> clazz) {
        Enum<?>[] values = clazz.getEnumConstants();
        List<EnumDictItemVO> items = new ArrayList<>(values.length);
        for (Enum<?> v : values) {
            try {
                Field valueField = clazz.getDeclaredField("value");
                valueField.setAccessible(true);
                Object valueObj = valueField.get(v);

                Field descField = clazz.getDeclaredField("desc");
                descField.setAccessible(true);
                Object descObj = descField.get(v);

                items.add(EnumDictItemVO.builder()
                        .value(valueObj == null ? null : String.valueOf(valueObj))
                        .desc(descObj == null ? null : ENGLISH.getOrDefault(String.valueOf(descObj), String.valueOf(descObj)))
                        .build());
            } catch (Exception e) {
                log.error("读取枚举字段失败: class={}, name={}", clazz.getSimpleName(), v.name(), e);
                throw new ServiceException("类型错误");
            }
        }
        return items;
    }
}
