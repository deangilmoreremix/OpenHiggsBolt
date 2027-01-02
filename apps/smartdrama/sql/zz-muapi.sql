-- MuAPI, bring your own key. Generated once for fresh installs; safe to run again.
-- Existing installations: run this file by hand. Nothing here stores a key.
-- Every model is free on the SmartDrama side because each user pays MuAPI with their own key.
SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS `aid_user_muapi_key` (
  `user_id` bigint NOT NULL,
  `key_cipher` varchar(1024) NOT NULL COMMENT 'AES-256-GCM ciphertext, never the key itself',
  `create_time` datetime NULL,
  `update_time` datetime NULL,
  PRIMARY KEY (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;

INSERT INTO `aid_ai_provider` (`id`,`provider_name`,`provider_code`,`base_url`,`api_key`,`status`,`del_flag`,
  `api_key_apply_url`,`supports_callback`,`display_order`,`create_time`,`create_by`,`remark`)
SELECT 9001,'MuAPI (your own key)','muapi','https://api.muapi.ai/api/v1','','0','0','https://muapi.ai',0,1,NOW(),'installation',
  'Users add their own key under Account settings. The address comes from server configuration; the key and URL in this row are not used.'
FROM DUAL WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_provider` WHERE `provider_code`='muapi');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9001,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-claude-sonnet-4-6','claude-sonnet-4-6','Claude Sonnet 4.6 (MuAPI)','text','text','muapi-text','{"contextWindowTokens":200000,"maxOutputTokens":8192}',1,1,0,0,1,1,0,0,0,0,0,NULL,NULL,NULL,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-claude-sonnet-4-6');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9002,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-nano-banana-2','nano-banana-2','Nano Banana 2 (MuAPI)','image','text_to_image','muapi-image','{"sizeOptions":["1K","2K","4K"],"defaultSize":"2K","aspectRatioOptions":["1:1","16:9","9:16","4:3","3:4","2:3","3:2","21:9"],"defaultAspectRatio":"1:1","allowCustomWH":false,"maxReferenceImages":0,"minReferenceImages":0}',1,0,0,0,1,1,1,1,0,0,0,'2K','1:1',NULL,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-nano-banana-2');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9003,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-nano-banana-2-edit','nano-banana-2-edit','Nano Banana 2 Edit (MuAPI)','image','image_to_image','muapi-image','{"sizeOptions":["1K","2K","4K"],"defaultSize":"2K","aspectRatioOptions":["1:1","16:9","9:16","4:3","3:4","2:3","3:2","21:9"],"defaultAspectRatio":"1:1","allowCustomWH":false,"maxReferenceImages":14,"minReferenceImages":1}',1,0,1,1,1,1,1,1,0,0,0,'2K','1:1',NULL,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-nano-banana-2-edit');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9004,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-seedream-v4.5','bytedance-seedream-v4.5','Seedream 4.5 (MuAPI)','image','text_to_image','muapi-image','{"sizeOptions":["2K","4K"],"defaultSize":"2K","aspectRatioOptions":["1:1","16:9","9:16","4:3","3:4","2:3","3:2","21:9"],"defaultAspectRatio":"1:1","allowCustomWH":false,"maxReferenceImages":0,"minReferenceImages":0}',1,0,0,0,1,1,1,1,0,0,0,'2K','1:1',NULL,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-seedream-v4.5');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9005,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-seedance-2-vip-i2v','seedance-2-vip-image-to-video','Seedance 2.0 VIP image to video (MuAPI)','video','image_to_video','muapi-video','{"durationOptions":[4,5,6,7,8,9,10,11,12,13,14,15],"defaultDurationSeconds":5,"aspectRatioOptions":["16:9","9:16","1:1","4:3","3:4","21:9"],"defaultAspectRatio":"16:9","maxReferenceImages":2,"minReferenceImages":1,"supportsAudio":false}',1,0,1,1,1,1,1,0,1,1,1,NULL,'16:9',5,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-seedance-2-vip-i2v');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9006,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-kling-v2.1-master-i2v','kling-v2.1-master-i2v','Kling 2.1 Master image to video (MuAPI)','video','image_to_video','muapi-video','{"durationOptions":[5,10],"defaultDurationSeconds":5,"aspectRatioOptions":["16:9","9:16","1:1"],"defaultAspectRatio":"16:9","maxReferenceImages":1,"minReferenceImages":1,"supportsAudio":false}',1,0,1,0,1,1,1,0,1,1,0,NULL,'16:9',5,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-kling-v2.1-master-i2v');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9007,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-minimax-speech-2.6-turbo','minimax-speech-2.6-turbo','MiniMax Speech 2.6 Turbo (MuAPI)','audio','audio','muapi-speech','{"ttsTextRequired":true,"ttsVoiceRequired":true,"maxPromptCharacters":10000,"audioFormatOptions":["mp3","wav","flac","pcm"],"defaultAudioFormat":"mp3","speechRateMin":-50,"speechRateMax":100,"pitchMin":-12,"pitchMax":12,"emotionOptions":["happy","sad","angry","fearful","disgusted","surprised","neutral"]}',1,0,0,0,1,1,0,0,0,0,0,NULL,NULL,NULL,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-minimax-speech-2.6-turbo');

INSERT INTO `aid_ai_model` (`id`,`provider_id`,`model_code`,`real_model_code`,`model_name`,`model_type`,`generate_mode`,`protocol`,`capability_json`,`supports_text_input`,`supports_system_prompt`,`supports_image_input`,`supports_multi_image_input`,`max_output_count`,`default_output_count`,`supports_aspect_ratio`,`supports_size_preset`,`supports_duration`,`supports_first_frame`,`supports_last_frame`,`default_size_code`,`default_aspect_ratio`,`default_duration_seconds`,`cost_credits`,`billing_multiplier`,`billing_mode`,`billing_version`,`is_free`,`priority`,`status`,`del_flag`,`image_refine`,`capability_inited`,`create_by`,`create_time`)
SELECT 9008,(SELECT `id` FROM `aid_ai_provider` WHERE `provider_code`='muapi'),'muapi-minimax-speech-2.6-hd','minimax-speech-2.6-hd','MiniMax Speech 2.6 HD (MuAPI)','audio','audio','muapi-speech','{"ttsTextRequired":true,"ttsVoiceRequired":true,"maxPromptCharacters":10000,"audioFormatOptions":["mp3","wav","flac","pcm"],"defaultAudioFormat":"mp3","speechRateMin":-50,"speechRateMax":100,"pitchMin":-12,"pitchMax":12,"emotionOptions":["happy","sad","angry","fearful","disgusted","surprised","neutral"]}',1,0,0,0,1,1,0,0,0,0,0,NULL,NULL,NULL,0,1,'FIXED',1,1,100,'0','0',0,1,'installation',NOW() FROM DUAL
WHERE NOT EXISTS (SELECT 1 FROM `aid_ai_model` WHERE `model_code`='muapi-minimax-speech-2.6-hd');

-- Offer the models in the business model pools. MuAPI entries go first.
UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9001)
 WHERE `model_type`='text' AND NOT JSON_CONTAINS(`model_ids`,'9001');

UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9004)
 WHERE `model_type`='image' AND `generate_mode`='text_to_image' AND NOT JSON_CONTAINS(`model_ids`,'9004');

UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9002)
 WHERE `model_type`='image' AND `generate_mode`='text_to_image' AND NOT JSON_CONTAINS(`model_ids`,'9002');

UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9003)
 WHERE `model_type`='image' AND `generate_mode`='image_to_image' AND `func_code`<>'image_upscale' AND NOT JSON_CONTAINS(`model_ids`,'9003');

UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9006)
 WHERE `func_code` IN ('main_storyboard_video_image','main_storyboard_video_grid') AND NOT JSON_CONTAINS(`model_ids`,'9006');

UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9005)
 WHERE `func_code` IN ('main_storyboard_video_image','main_storyboard_video_grid') AND NOT JSON_CONTAINS(`model_ids`,'9005');

UPDATE `aid_ai_model_func_config` SET `model_ids`=JSON_ARRAY_INSERT(`model_ids`,'$[0]',9005)
 WHERE `func_code`='main_storyboard_video_edge' AND NOT JSON_CONTAINS(`model_ids`,'9005');

-- Voices (MuAPI voice_id values).
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_expressive_narrator','Expressive narrator','en-US','neutral',1,1,1,'mp3',100,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-turbo' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_expressive_narrator');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_CalmWoman','Calm woman','en-US','female',1,1,1,'mp3',99,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-turbo' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_CalmWoman');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_Graceful_Lady','Graceful lady','en-US','female',1,1,1,'mp3',98,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-turbo' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_Graceful_Lady');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_radiant_girl','Radiant girl','en-US','female',1,1,1,'mp3',97,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-turbo' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_radiant_girl');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_compelling_lady1','Compelling lady','en-US','female',1,1,1,'mp3',96,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-turbo' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_compelling_lady1');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_Trustworth_Man','Trustworthy man','en-US','male',1,1,1,'mp3',95,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-turbo' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_Trustworth_Man');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_magnetic_voiced_man','Magnetic man','en-US','male',1,1,1,'mp3',94,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-turbo' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_magnetic_voiced_man');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_Diligent_Man','Diligent man','en-US','male',1,1,1,'mp3',93,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-turbo' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_Diligent_Man');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_Gentle-voiced_man','Gentle-voiced man','en-US','male',1,1,1,'mp3',92,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-turbo' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_Gentle-voiced_man');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_PlayfulGirl','Playful girl','en-US','female',1,1,1,'mp3',91,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-turbo' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_PlayfulGirl');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_expressive_narrator','Expressive narrator','en-US','neutral',1,1,1,'mp3',100,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_expressive_narrator');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_CalmWoman','Calm woman','en-US','female',1,1,1,'mp3',99,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_CalmWoman');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_Graceful_Lady','Graceful lady','en-US','female',1,1,1,'mp3',98,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_Graceful_Lady');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_radiant_girl','Radiant girl','en-US','female',1,1,1,'mp3',97,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_radiant_girl');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_compelling_lady1','Compelling lady','en-US','female',1,1,1,'mp3',96,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_compelling_lady1');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_Trustworth_Man','Trustworthy man','en-US','male',1,1,1,'mp3',95,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_Trustworth_Man');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_magnetic_voiced_man','Magnetic man','en-US','male',1,1,1,'mp3',94,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_magnetic_voiced_man');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_Diligent_Man','Diligent man','en-US','male',1,1,1,'mp3',93,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_Diligent_Man');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_Gentle-voiced_man','Gentle-voiced man','en-US','male',1,1,1,'mp3',92,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_Gentle-voiced_man');
INSERT INTO `aid_ai_voice_library` (`provider_id`,`model_id`,`voice_code`,`voice_name`,`language`,`gender`,`supports_emotion`,`supports_speed`,`supports_pitch`,`audio_format`,`sort_order`,`create_by`,`create_time`)
SELECT m.`provider_id`,m.`id`,'English_PlayfulGirl','Playful girl','en-US','female',1,1,1,'mp3',91,'installation',NOW() FROM `aid_ai_model` m
WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND NOT EXISTS (SELECT 1 FROM `aid_ai_voice_library` v WHERE v.`model_id`=m.`id` AND v.`voice_code`='English_PlayfulGirl');

-- Video export. The upstream default is Tencent MPS, switched off and without credentials, so export could not run.
-- Compose with the server's own FFmpeg instead (every deploy image installs it). Only that untouched default is
-- changed: an admin who set up or switched on a cloud engine keeps it. Safe to run again.
UPDATE `aid_config` m
  JOIN `aid_config` e ON e.category = 'mps' AND e.config_name = 'enabled' AND e.config_value = 'false'
  JOIN `aid_config` k ON k.category = 'mps' AND k.config_name = 'tencentSecretId' AND IFNULL(k.config_value, '') = ''
   SET m.config_value = 'local-ffmpeg', m.update_time = NOW(),
       e.config_value = 'true', e.update_time = NOW()
 WHERE m.category = 'mps' AND m.config_name = 'processMode' AND m.config_value = 'tencent-mps';
