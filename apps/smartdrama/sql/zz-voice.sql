-- Voices: English only, all MuAPI voice_id values (seeded by zz-muapi.sql). Safe to run again.
-- Existing installations: run this file by hand after zz-muapi.sql.
-- The bundled voices came with Chinese recordings, so they are switched off. A MuAPI voice has no
-- recording until someone first previews it with their own key; it is then kept on the voice row.
SET NAMES utf8mb4;

UPDATE `aid_ai_voice_library` SET `status`='1'
 WHERE `status`='0' AND `sample_url` LIKE '/aid/voice/sample/%';

-- Each MuAPI voice exists on both speech models; say which is which in the list.
UPDATE `aid_ai_voice_library` v JOIN `aid_ai_model` m ON m.`id`=v.`model_id`
   SET v.`voice_name`=CONCAT(v.`voice_name`,' (HD)')
 WHERE m.`model_code`='muapi-minimax-speech-2.6-hd' AND v.`voice_name` NOT LIKE '% (HD)';
