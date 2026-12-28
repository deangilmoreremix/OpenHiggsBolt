-- Assistants and script agents on MuAPI. Run after zz-muapi.sql; safe to run again.
-- The bundled agents name DeepSeek models, which need a platform key. Where that provider has no key,
-- the same model codes now run claude-sonnet-4-6 on each user's own MuAPI key.
SET NAMES utf8mb4;

UPDATE `aid_ai_model`
SET `capability_json`='{"contextWindowTokens":200000,"maxOutputTokens":8192,"supportsStreaming":true,"supportsToolCalling":true,"supportsImageInput":false}'
WHERE `model_code`='muapi-claude-sonnet-4-6';

DROP TEMPORARY TABLE IF EXISTS `zz_agent_models`;
CREATE TEMPORARY TABLE `zz_agent_models` AS
SELECT m.`id` FROM `aid_ai_model` m LEFT JOIN `aid_ai_provider` p ON p.`id`=m.`provider_id`
WHERE m.`model_code` IN ('deepseek-flash','deepseek-v4-pro','deepseek-v4.1-flash') AND m.`model_type`='text'
  AND IFNULL(p.`api_key`,'')='';

DELETE FROM `aid_ai_model_protocol_binding` WHERE `model_id` IN (SELECT `id` FROM `zz_agent_models`);
DELETE FROM `aid_ai_model_capability` WHERE `model_id` IN (SELECT `id` FROM `zz_agent_models`);

UPDATE `aid_ai_model` m JOIN `zz_agent_models` z ON z.`id`=m.`id`
JOIN `aid_ai_model` s ON s.`model_code`='muapi-claude-sonnet-4-6'
SET m.`provider_id`=s.`provider_id`, m.`real_model_code`=s.`real_model_code`, m.`protocol`=s.`protocol`,
    m.`model_name`=s.`model_name`, m.`capability_json`=s.`capability_json`, m.`supports_image_input`=0,
    m.`supports_multi_image_input`=0, m.`is_free`=1, m.`cost_credits`=0, m.`billing_mode`='FIXED',
    m.`status`='0', m.`del_flag`='0';

DROP TEMPORARY TABLE `zz_agent_models`;
