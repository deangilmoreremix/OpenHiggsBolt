// Typed re-export of the shared prompt primitives (packages/studio/src/components/prompt/PromptComposer.jsx).
// tsc infers only `ref` props for the JS forwardRef components, so these are widened to ComponentType<any>;
// runtime behavior is the shared package's, unchanged.
import type { ComponentType } from 'react';
import * as P from 'studio/src/components/prompt/PromptComposer';

const loose = (c: unknown) => c as ComponentType<any>;

export const PromptTextarea = loose(P.PromptTextarea);
export const PromptControls = loose(P.PromptControls);
export const PromptAction = loose(P.PromptAction);
export const PromptPopover = loose(P.PromptPopover);

export const {
  PromptComposer, PromptFooter, PromptPopoverHeader, PromptMenuList, PromptMenuItem, PromptChevronIcon,
  PromptSegmentedControl, PromptSegmentOption, PromptAspectRatioIcon, PromptDurationIcon, PromptQualityIcon,
  promptControlClassName, promptMediaButtonClassName, PROMPT_MEDIA_PREVIEW_CLASS, PROMPT_CONTROL_LABEL_CLASS,
} = P;
