import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, Images, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import api from '@/lib/api';
import ProfilePicture from './ProfilePicture.jsx';

const profilePicturePresets = [
  { id: 'winter-cat', label: 'Winter cat' },
  { id: 'campus', label: 'University hall' },
  { id: 'evergreen', label: 'Winter evergreen' },
];

const maxBytes = 5 * 1024 * 1024;
const cropSize = 384;
const initialCrop = { zoom: 1, horizontal: 0, vertical: 0 };
const controls = [
  ['zoom', 'Zoom', 1, 3, 0.05],
  ['horizontal', 'Horizontal position', -100, 100, 1],
  ['vertical', 'Vertical position', -100, 100, 1],
];
const supportedTypes = ['image/jpeg', 'image/png', 'image/webp'];

async function openPhoto(file) {
  if (file.size > maxBytes) throw new Error('Choose an image no larger than 5 MB.');
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const signature = String.fromCharCode(...bytes);
  const mimeType = bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff ? 'image/jpeg' :
    signature.startsWith('\x89PNG\r\n\x1a\n') ? 'image/png' :
      signature.startsWith('RIFF') && signature.slice(8) === 'WEBP' ? 'image/webp' : null;
  if (!mimeType || (file.type && mimeType !== file.type)) {
    throw new Error('Choose a JPEG, PNG, or WebP image.');
  }
  let bitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('This image could not be opened. Try another photo.');
  }
  if (bitmap.width * bitmap.height > 20_000_000) {
    bitmap.close();
    throw new Error('Choose an image with smaller dimensions.');
  }
  return { bitmap, file, mimeType };
}

function cropPhoto(canvas, image, crop) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const side = Math.max(1, Math.floor(Math.min(image.width, image.height) / crop.zoom));
  const x = Math.round((image.width - side) * (crop.horizontal + 100) / 200);
  const y = Math.round((image.height - side) * (crop.vertical + 100) / 200);
  context.clearRect(0, 0, cropSize, cropSize);
  context.drawImage(image, x, y, side, side, 0, 0, cropSize, cropSize);
}

export default function ProfilePictureEditor({ picture, account, onSaved }) {
  const [mode, setMode] = useState(null);
  const [portalTheme, setPortalTheme] = useState(undefined);
  const [photo, setPhoto] = useState(null);
  const bitmap = photo?.bitmap;
  const [crop, setCrop] = useState(initialCrop);
  const [preset, setPreset] = useState('');
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [activity, setActivity] = useState(null);
  const busy = activity !== null;
  const canvas = useRef(null);
  const trigger = useRef(null);
  const fileAttempt = useRef(0);
  const saving = useRef(false);

  useEffect(() => {
    if (bitmap && canvas.current) cropPhoto(canvas.current, bitmap, crop);
  }, [bitmap, crop]);

  useEffect(() => () => bitmap?.close(), [bitmap]);
  useEffect(() => () => { fileAttempt.current += 1; }, []);

  function closeDialog() {
    fileAttempt.current += 1;
    setMode(null);
    setPhoto(null);
    setActivity(null);
  }

  function openDialog(nextMode) {
    setError('');
    setStatus('');
    setPreset(profilePicturePresets.some(({ id }) => id === picture) ? picture : '');
    setCrop(initialCrop);
    setMode(nextMode);
  }

  async function chooseFile(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    const attempt = ++fileAttempt.current;
    setError('');
    setPhoto(null);
    setActivity('opening');
    try {
      const image = await openPhoto(file);
      if (attempt !== fileAttempt.current) {
        image.bitmap.close();
        return;
      }
      setCrop(initialCrop);
      setPhoto(image);
    } catch (failure) {
      if (attempt === fileAttempt.current) setError(failure.message);
    } finally {
      if (attempt === fileAttempt.current) setActivity(null);
    }
  }

  async function save(event) {
    event.preventDefault();
    if (saving.current || busy || (mode === 'photo' && !photo) || (mode === 'preset' && !preset)) return;
    saving.current = true;
    setActivity('saving');
    setError('');
    try {
      const headers = { 'X-Profile-Account': account };
      let response;
      if (mode === 'remove') {
        response = await api.delete('/profile/me/picture', { headers });
      } else if (mode === 'preset') {
        response = await api.put('/profile/me/picture', { preset }, { headers });
      } else {
        response = await api.put('/profile/me/picture', photo.file, {
          params: crop,
          headers: { ...headers, 'Content-Type': photo.mimeType },
        });
      }
      onSaved(response.data.data.profilePicture);
      setStatus(mode === 'remove' ? 'Profile picture removed.' : 'Profile picture saved.');
      closeDialog();
    } catch (failure) {
      setError(failure.response?.data?.error?.message ?? failure.message ?? 'Could not save your profile picture.');
    } finally {
      saving.current = false;
      setActivity(null);
    }
  }

  const title = mode === 'remove' ? 'Remove profile picture' : mode === 'preset' ? 'Choose an avatar' : picture ? 'Change photo' : 'Upload a photo';

  return <>
    <DropdownMenu onOpenChange={open => {
      if (!open || !trigger.current) return;
      const theme = getComputedStyle(trigger.current);
      setPortalTheme({
        '--picture-ink': theme.getPropertyValue('--profile-ink'),
        '--picture-paper': theme.getPropertyValue('--profile-paper'),
        '--picture-line': theme.getPropertyValue('--profile-line'),
        '--picture-warm': theme.getPropertyValue('--profile-champagne'),
      });
    }}>
      <DropdownMenuTrigger ref={trigger} className="profile-picture-camera" aria-label="Edit profile picture">
        <Camera size={17} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="profile-picture-menu" style={portalTheme} align="end" sideOffset={8}>
        <DropdownMenuItem onClick={() => openDialog('photo')}><ImagePlus />{picture ? 'Change photo' : 'Upload a photo'}</DropdownMenuItem>
        <DropdownMenuItem onClick={() => openDialog('preset')}><Images />Choose an avatar</DropdownMenuItem>
        {picture && <DropdownMenuItem onClick={() => openDialog('remove')}><Trash2 />Remove profile picture</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    <span className="sr-only" role="status">{status}</span>

    <Dialog open={Boolean(mode)} onOpenChange={open => { if (!open && !saving.current) closeDialog(); }}>
      <DialogContent className="profile-picture-dialog" style={portalTheme} showCloseButton={false} finalFocus={trigger}>
        <form className="profile-picture-form" onSubmit={save}>
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>
              {mode === 'photo' ? 'Choose a JPEG, PNG, or WebP image up to 5 MB, then adjust the crop.' :
                mode === 'preset' ? 'Preview an illustrated avatar before saving it.' :
                  'Your profile and account menu will return to your initials.'}
            </DialogDescription>
          </DialogHeader>

          {mode === 'photo' && <>
            <label className="profile-picture-picker">
              Photo
              <input type="file" accept={supportedTypes.join(',')} onChange={chooseFile} disabled={busy} />
            </label>
            {bitmap && <>
              <canvas ref={canvas} width={cropSize} height={cropSize} className="profile-picture-preview" aria-label="Cropped photo preview" />
              <div className="profile-picture-crop-controls">
                {controls.map(([key, label, min, max, step]) => (
                  <label key={key}>{label}
                    <input type="range" min={min} max={max} step={step} value={crop[key]} disabled={busy}
                      onChange={event => setCrop({ ...crop, [key]: Number(event.target.value) })} />
                  </label>
                ))}
              </div>
            </>}
          </>}

          {mode === 'preset' && <fieldset className="profile-picture-options" disabled={busy}>
            <legend className="sr-only">Available avatars</legend>
            {profilePicturePresets.map(({ id, label }) => (
              <label key={id} className="profile-picture-option">
                <input type="radio" name="profile-avatar" value={id} checked={preset === id} onChange={() => setPreset(id)} />
                <span className="profile-picture-option-art"><ProfilePicture picture={id} /></span>
                <span>{label}</span>
              </label>
            ))}
          </fieldset>}

          {error && <p className="profile-picture-error" role="alert">{error}</p>}
          {busy && <p className="sr-only" role="status">{activity === 'saving' ? 'Saving profile picture…' : 'Opening photo…'}</p>}
          <DialogFooter className="profile-picture-actions">
            <Button variant="outline" type="button" onClick={closeDialog} disabled={activity === 'saving'}>Cancel</Button>
            <Button type="submit" disabled={busy || (mode === 'preset' && !preset) || (mode === 'photo' && !bitmap)}>
              {activity === 'saving' ? 'Saving…' : mode === 'remove' ? 'Remove' : 'Save'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  </>;
}
