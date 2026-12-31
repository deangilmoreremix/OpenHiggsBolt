package com.aid.muapi;

import com.aid.common.exception.ServiceException;
import com.aid.domain.vo.AiModelConfigVo;
import com.aid.muapi.mapper.AidUserMuapiKeyMapper;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.Date;
import java.util.regex.Pattern;

/** Stores each user's MuAPI key and puts it on model configurations resolved for that user. */
@Slf4j
@Service
public class MuapiKeyService {
    private static final Pattern KEY = Pattern.compile("[A-Za-z0-9._\\-]{8,256}");
    private final AidUserMuapiKeyMapper mapper;
    private final MuapiKeyCipher cipher;
    private final String baseUrl;

    public MuapiKeyService(AidUserMuapiKeyMapper mapper,
                           @Value("${aid.muapi.key-secret:${SMARTDRAMA_KEY_ENCRYPTION_SECRET:}}") String secret,
                           @Value("${aid.muapi.base-url:${MUAPI_BASE_URL:https://api.muapi.ai/api/v1}}") String baseUrl) {
        this.mapper = mapper;
        this.cipher = new MuapiKeyCipher(secret);
        this.baseUrl = baseUrl;
    }

    /** Marks a stored key that was copied from the user's site, so it follows changes made there. */
    private static final String SITE = "site:";

    public void save(long userId, String apiKey) {
        store(userId, apiKey, "");
    }

    /** Stores the key the user saved on their site. It replaces any key already held. */
    public void saveFromSite(long userId, String apiKey) {
        String value = apiKey == null ? "" : apiKey.trim();
        if (fromSite(userId) && value.equals(find(userId))) return;
        store(userId, value, SITE);
    }

    /** The site no longer has a key: drop the copy. A key typed into this app stays. */
    public void removeFromSite(long userId) {
        if (fromSite(userId)) remove(userId);
    }

    public boolean fromSite(long userId) {
        AidUserMuapiKey row = mapper.selectById(userId);
        return row != null && row.getKeyCipher() != null && row.getKeyCipher().startsWith(SITE);
    }

    private void store(long userId, String apiKey, String source) {
        String value = apiKey == null ? "" : apiKey.trim();
        if (!KEY.matcher(value).matches()) {
            throw new ServiceException("这不像是有效的 MuAPI API Key");
        }
        AidUserMuapiKey row = new AidUserMuapiKey();
        row.setUserId(userId);
        row.setKeyCipher(source + cipher.encrypt(userId, value));
        row.setUpdateTime(new Date());
        if (mapper.updateById(row) == 0) {
            row.setCreateTime(row.getUpdateTime());
            try {
                mapper.insert(row);
            } catch (org.springframework.dao.DuplicateKeyException concurrentSave) {
                row.setCreateTime(null);
                mapper.updateById(row);
            }
        }
    }

    public void remove(long userId) {
        mapper.deleteById(userId);
    }

    /** When the key was last saved, or null when none is stored. The key itself is never returned. */
    public Date savedAt(long userId) {
        AidUserMuapiKey row = mapper.selectById(userId);
        return row == null ? null : row.getUpdateTime();
    }

    /**
     * Replaces whatever connection the provider row holds. There is deliberately no fallback to an
     * administrator key: without a user key the configuration simply has none.
     */
    public void applyConnection(AiModelConfigVo config, Long userId, boolean adminTest) {
        config.setBaseUrl(baseUrl);
        config.setApiSecret(null);
        config.setApiKey(adminTest || userId == null ? null : find(userId));
    }

    private String find(long userId) {
        AidUserMuapiKey row = mapper.selectById(userId);
        if (row == null) return null;
        try {
            String stored = row.getKeyCipher();
            if (stored != null && stored.startsWith(SITE)) stored = stored.substring(SITE.length());
            return cipher.decrypt(userId, stored);
        } catch (ServiceException unreadable) {
            log.warn("stored MuAPI key cannot be decrypted, userId={}", userId);
            return null;
        }
    }
}
