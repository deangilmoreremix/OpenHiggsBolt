package com.aid.muapi;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

class MuapiQuotePriceTest {
    private final ObjectMapper json = new ObjectMapper();

    @Test
    void showsOnlyWhatMuapiSaid() throws Exception {
        assertEquals("About $0.15 on MuAPI", MuapiQuotePrice.format("0.15", 1));
        assertEquals("About $0.45 on MuAPI", MuapiQuotePrice.format(MuapiApi.cost(json.readTree("{\"data\":{\"cost\":0.15}}")), 3));
        assertNull(MuapiQuotePrice.format(MuapiApi.cost(json.readTree("{}")), 1));
        assertNull(MuapiQuotePrice.format("free", 1));
        assertNull(MuapiQuotePrice.format("0", 1));
    }
}
