'use client';

import React from 'react';
import { Button, Card, Empty, Failure, Field, Grid, Media, PaidButton, Select } from './parts.jsx';
import { VOICES } from './options.js';

const KINDS = [['character', 'Characters'], ['scene', 'Locations'], ['prop', 'Props']];
const VOICE_OPTIONS = [{ id: '', label: 'No voice chosen' }, ...VOICES.map((id) => ({ id, label: id.replace('English_', '').replace(/_/g, ' ') }))];

function Asset({ studio, asset }) {
  const { running, saveItem } = studio;
  const set = (key) => (value) => saveItem('assets', asset.id, { [key]: value });
  return (
    <Card title={asset.name || 'Unnamed'}>
      <Media url={asset.image_url} kind="image" label={`${asset.name} reference image`} />
      <Failure item={asset} />
      <Field label="Name" value={asset.name} disabled={running} onSave={set('name')} />
      <Field label="Description" rows={3} value={asset.description} disabled={running} onSave={set('description')} />
      {asset.kind === 'character' && (
        <>
          <Field label="Outfit" value={asset.outfit} disabled={running} onSave={set('outfit')} />
          <Select label="Voice" options={VOICE_OPTIONS} value={asset.voice_id} disabled={running} onSave={set('voice_id')} />
        </>
      )}
      <div className="flex flex-wrap gap-2">
        <PaidButton studio={studio} action="images" ids={[asset.id]} label={asset.image_url ? 'Redo image' : 'Make image'} />
        <Button help="Removes this from the project." disabled={running} onClick={() => saveItem('assets', asset.id, null)}>Remove</Button>
      </div>
    </Card>
  );
}

export default function AssetsStep({ studio }) {
  const { assets } = studio.project;
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <PaidButton studio={studio} action="assets" label={assets.length ? 'List them again' : 'List characters, locations and props'} />
        {assets.length > 0 && <PaidButton studio={studio} action="images" label="Make all missing images" />}
      </div>
      {!assets.length && <Empty>Nothing listed yet. Write the script first.</Empty>}
      {KINDS.map(([kind, heading]) => {
        const items = assets.filter((a) => a.kind === kind);
        return items.length > 0 && (
          <section key={kind} className="flex flex-col gap-2">
            <h2 className="text-sm font-bold text-white">{heading}</h2>
            <Grid>{items.map((asset) => <Asset key={asset.id} studio={studio} asset={asset} />)}</Grid>
          </section>
        );
      })}
    </>
  );
}
