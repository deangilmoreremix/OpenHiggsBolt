'use client';

// Ported from aid-studio (https://github.com/shijue-aid/aid-studio), components/steps/storyboard-script/StoryboardScriptListView.tsx.
// MIT License, Copyright (c) 2026 光子讯息(杭州)科技有限公司. See THIRD_PARTY_NOTICES.md.
// Changes: antd/react-sortablejs replaced by plain buttons and @dnd-kit, English, our shot fields.

import React, { Fragment, useState } from 'react';
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Failure, PaidButton } from '../parts.jsx';
import { FrameCard } from './FrameCard.jsx';
import { number2 } from './shared.js';

function References({ assets, onPreview }) {
  const images = assets.filter((a) => a.image_url);
  if (!images.length) return <div className="storyboard-reference-card">No reference images yet</div>;
  return (
    <div className="storyboard-block-card storyboard-reference-card has-image storyboard-reference-card--has-image">
      <div className="storyboard-block-card-header">
        <span className="storyboard-block-image-title">
          {images[0].name}
          {images.length > 1 && <span className="storyboard-reference-count">{images.length} images</span>}
        </span>
      </div>
      <div className="storyboard-block-image-wrap" onClick={() => onPreview(images)}>
        <img src={images[0].image_url} alt={images[0].name} className="storyboard-block-thumb" />
      </div>
      <div className="scene-card-image-footer asset-action-footer">
        <button type="button" data-help-text="Shows the reference images full size." onClick={() => onPreview(images)}>Preview</button>
      </div>
    </div>
  );
}

function Script({ shot, scene, assets }) {
  const lines = [['Scene', scene], ['Visual', shot.visual], ['Motion', shot.motion], ['Sound', shot.audio],
    ['Dialogue', shot.dialogue && `${shot.speaker ? `${shot.speaker}: ` : ''}${shot.dialogue}`], ['In this shot', assets.map((a) => a.name).join(', ')]];
  return lines.map(([label, value]) => <p key={label}>{label}: {value || 'None'}</p>);
}

function Row({ view, shot, index }) {
  const { studio } = view;
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging } = useSortable({ id: shot.id, disabled: studio.running });
  const assets = view.assetsOf(shot);
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={`storyboard-list-item${isDragging ? ' storyboard-list-item--dragging' : ''}`}>
      <div className="storyboard-list-header">
        <button type="button" ref={setActivatorNodeRef} {...attributes} {...listeners} className="storyboard-drag-handle" aria-label={`Drag to reorder shot ${index + 1}`} data-help-text="Drag to reorder.">⠿</button>
        <div className="storyboard-list-title"><h3 className="storyboard-title-text">Shot {number2(index)}</h3></div>
        <div className="storyboard-list-actions">
          <button type="button" className="storyboard-action-link" data-help-text="Opens the Video step." onClick={view.onGoVideo}>Video generation</button>
          <button type="button" data-help-text="Edit this shot's text and who is in it." disabled={studio.running} onClick={() => view.onEdit(shot)}>Edit script</button>
          <span className="md-paid"><PaidButton studio={studio} action="frames" ids={[shot.id]} label={shot.frame_url ? 'Redo frame' : 'Make frame'} /></span>
          <button type="button" data-help-text="Adds a copy of this shot's text below it." disabled={studio.running} onClick={() => view.onCopy(index)}>Copy shot</button>
          <button type="button" data-help-text="Removes this shot from the project." disabled={studio.running} onClick={() => view.onRemove(shot)}>Delete shot</button>
        </div>
      </div>
      <div className="storyboard-list-body">
        <div className="storyboard-block storyboard-block-small">
          <div className="storyboard-block-title">Storyboard frame:</div>
          <FrameCard view={view} shot={shot} index={index} />
        </div>
        <div className="storyboard-block storyboard-block-small">
          <div className="storyboard-block-title">Reference images:</div>
          <References assets={assets} onPreview={view.onPreview} />
        </div>
        <div className="storyboard-block storyboard-block-script">
          <div className="storyboard-block-title">Shot script:</div>
          <Failure item={shot} />
          <div className="storyboard-script-content" onClick={() => !studio.running && view.onEdit(shot)}>
            <Script shot={shot} scene={view.sceneName(shot)} assets={assets} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function ListView({ view, onReorder, onInsert, onAdd }) {
  const { studio } = view;
  const { shots } = studio.project;
  const [slot, setSlot] = useState(null);
  const sensors = useSensors(useSensor(PointerSensor), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  function onDragEnd({ active, over }) {
    if (over && active.id !== over.id) onReorder(active.id, over.id);
  }
  return (
    <div className="storyboard-list">
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={shots.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          {shots.map((shot, index) => (
            <Fragment key={shot.id}>
              {index > 0 && (
                <div className="storyboard-insert-gap" onMouseEnter={() => setSlot(index)} onMouseLeave={() => setSlot(null)}>
                  <div className={`storyboard-insert-ui${slot === index ? '' : ' storyboard-insert-ui--hidden'}`}>
                    <div className="storyboard-insert-dash-line" aria-hidden="true" />
                    <button type="button" className="storyboard-insert-plus" aria-label={`Insert blank shot before shot ${index + 1}`} data-help-text="Inserts a blank shot here."
                      disabled={studio.running} onFocus={() => setSlot(index)} onClick={() => onInsert(index)}>+</button>
                    <span className="storyboard-insert-label">Insert blank shot</span>
                  </div>
                </div>
              )}
              <Row view={view} shot={shot} index={index} />
            </Fragment>
          ))}
        </SortableContext>
      </DndContext>
      <div className="storyboard-insert-gap">
        <div className="storyboard-insert-ui">
          <button type="button" className="storyboard-insert-label" data-help-text="Adds a blank shot at the end." disabled={studio.running} onClick={onAdd}>+ Add shot</button>
        </div>
      </div>
    </div>
  );
}
