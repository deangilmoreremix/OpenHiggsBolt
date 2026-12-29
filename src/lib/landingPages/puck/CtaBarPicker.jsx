import React from 'react';
import { createUsePuck } from '@puckeditor/core';
import { CtaPresetPicker } from './CtaPresetFields.jsx';

const usePuck = createUsePuck();
/** The bottom bar's button type, with an inline error for the link typed in the selected section. Only works inside <Puck>. */
export default function CtaBarPicker({ value, onChange, name }) {
  const url = usePuck((s) => String(s.selectedItem?.props?.url ?? ''));
  return <CtaPresetPicker id={name || 'ctabar'} preset={value} url={url} onPick={onChange} />;
}
