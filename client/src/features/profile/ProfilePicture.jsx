import { Landmark, TreePine } from 'lucide-react';

export default function ProfilePicture({ picture, children }) {
  if (picture?.startsWith('data:image/webp;base64,')) {
    return <img className="profile-picture-image" src={picture} alt="" />;
  }

  if (picture === 'winter-cat') {
    return <span className="profile-picture-preset" data-preset={picture} aria-hidden="true">
      <img src="/winter/closed.png" alt="" />
    </span>;
  }

  const Icon = picture === 'campus' ? Landmark : picture === 'evergreen' ? TreePine : null;
  return Icon ? <span className="profile-picture-preset" data-preset={picture} aria-hidden="true">
    <Icon strokeWidth={1.4} />
  </span> : children;
}
