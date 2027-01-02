package com.aid.voice.util;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.aid.compose.util.SubtitleDialogueFingerprint;
import org.junit.jupiter.api.Test;

class DialogueSubtitleFormatterTest {

    @Test
    void namesTheNarratorInTheLanguageOfTheLine() {
        assertEquals("Narrator: The rain stops", DialogueSubtitleFormatter.format("The rain stops."));
        assertEquals("Narrator: The rain stops", DialogueSubtitleFormatter.format("旁白：The rain stops"));
        assertEquals("旁白：雨停了", DialogueSubtitleFormatter.format("雨停了。"));
    }

    @Test
    void keepsEarlierFingerprints() {
        assertEquals(SubtitleDialogueFingerprint.of("旁白：The rain stops"),
                SubtitleDialogueFingerprint.of("Narrator: The rain stops"));
    }
}
