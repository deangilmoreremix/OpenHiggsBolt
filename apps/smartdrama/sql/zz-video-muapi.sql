-- MuAPI lip sync, multi-reference video and upscaling. Run after zz-muapi.sql; safe to run again.
-- Free on the SmartDrama side: each user pays MuAPI with their own key.
SET NAMES utf8mb4;

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9101,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-sync-lipsync','sync-lipsync','Sync Lipsync (MuAPI)','video','lip_sync','muapi-video','{"lipSync":true,"supportsVideoInput":true}',1,0,0,0,1,1,0,0,0,0,0,NULL,NULL,NULL,0,1,'FIXED',1,1,200,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-sync-lipsync');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9102,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-seedance-2-vip-omni','seedance-2-vip-omni-reference','Seedance 2.0 VIP multi-reference (MuAPI)','video','reference_to_video','muapi-video','{"durationOptions":[4,5,6,7,8,9,10,11,12,13,14,15],"defaultDurationSeconds":5,"aspectRatioOptions":["16:9","9:16","1:1","4:3","3:4","21:9"],"defaultAspectRatio":"16:9","maxReferenceImages":9,"supportsVideoInput":true,"maxReferenceVideos":3,"supportsReferenceAudio":true,"maxReferenceAudios":3,"referenceAudioRequiresGeneratedAudio":false,"referenceAudioMaxTotalDurationSeconds":15,"referenceAudioFormats":["mp3","wav"],"supportsAudio":false}',1,0,1,1,1,1,1,0,1,0,0,NULL,'16:9',5,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-seedance-2-vip-omni');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9103,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-seedvr2-upscale','seedvr2-image-upscale','SeedVR2 image upscale (MuAPI)','image','image_to_image','muapi-image','{"sizeOptions":["2K","4K"],"defaultSize":"4K","maxReferenceImages":1,"minReferenceImages":1}',0,0,1,0,1,1,0,1,0,0,0,'4K',NULL,NULL,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-seedvr2-upscale');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9104,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-ai-video-upscaler','ai-video-upscaler','AI video upscaler (MuAPI)','video','video_enhance','muapi-video','{"supportsVideoInput":true,"maxReferenceVideos":1,"minReferenceVideos":1,"maxReferenceImages":0}',0,0,0,0,1,1,0,0,0,0,0,NULL,NULL,NULL,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-ai-video-upscaler');

-- Model pools. MuAPI entries go first.
UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9102)
 WHERE `func_code` IN ('main_storyboard_video','main_storyboard_video_multi_pro') AND NOT JSON_CONTAINS(`model_ids`,'9102');
UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9103)
 WHERE `func_code`='image_upscale' AND NOT JSON_CONTAINS(`model_ids`,'9103');
UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9104)
 WHERE `func_code`='video_enhance' AND NOT JSON_CONTAINS(`model_ids`,'9104');

-- The lip sync pool only exists when the Relay lip sync model was bound; create it if missing.
INSERT INTO `aid_ai_model_func_config` (`func_name`,`func_code`,`model_type`,`generate_mode`,`model_ids`,`status`,`del_flag`,`create_by`,`create_time`)
SELECT 'Storyboard lip sync','storyboard_lip_sync','video','lip_sync',JSON_ARRAY(9101),'0','0','installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model_func_config` WHERE `func_code`='storyboard_lip_sync');
UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9101)
 WHERE `func_code`='storyboard_lip_sync' AND NOT JSON_CONTAINS(`model_ids`,'9101');

-- Pools that already use capability bindings need one for each new model.
INSERT INTO `aid_ai_business_model_binding` (`func_code`,`model_id`,`capability_code`,`default_capability`,`sort_order`,`create_by`,`create_time`)
SELECT p.`func_code`,p.`model_id`,p.`capability_code`,1,0,'installation',NOW() FROM (
  SELECT 'storyboard_lip_sync' AS `func_code`,9101 AS `model_id`,'lip_sync' AS `capability_code`
  UNION ALL SELECT 'main_storyboard_video',9102,'reference_to_video'
  UNION ALL SELECT 'main_storyboard_video_multi_pro',9102,'reference_to_video'
  UNION ALL SELECT 'image_upscale',9103,'image_to_image'
  UNION ALL SELECT 'video_enhance',9104,'video_enhance'
) p
WHERE EXISTS (SELECT 1 FROM `aid_ai_model_func_config` f WHERE f.`func_code`=p.`func_code`)
  AND NOT EXISTS (SELECT 1 FROM `aid_ai_business_model_binding` b WHERE b.`func_code`=p.`func_code` AND b.`model_id`=p.`model_id`);
