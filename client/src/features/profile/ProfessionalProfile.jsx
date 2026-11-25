import { useState } from 'react';
import { BookOpen, BriefcaseBusiness, CalendarDays, Check, Copy, GraduationCap, IdCard, Info, Landmark, Mail, ShieldCheck, TreePine, UserRound, UsersRound } from 'lucide-react';

import ScheduleStatusBadge from '@/components/advising/ScheduleStatusBadge.jsx';
import { formatProfileValue } from './profilePresentation.js';
import { Button } from '@/components/ui/button';
import campusCover from '../../assets/winter/profile-campus.jpg';
import winterSprig from '../../assets/winter/profile-sprig.png';
import ProfilePicture from './ProfilePicture.jsx';
import ProfilePictureEditor from './ProfilePictureEditor.jsx';
import './professional-profile.css';

function ProfilePlaceholder({ loading, children }) {
  return loading ? <span className="professional-profile__placeholder">{children}</span> : children;
}

function ProfileCover({ image }) {
  return <div className="professional-profile__cover">
    {image && <img src={image} alt="" fetchPriority="high" />}
  </div>;
}

function ProfileIdentity({ name, initials, role, roleIcon: RoleIcon, cover, loading, picture, pictureAccount, onPictureSaved }) {
  const avatar = <div className="professional-profile__avatar" aria-hidden="true">
    {!loading && <ProfilePicture picture={picture}><span>{initials}</span></ProfilePicture>}
  </div>;

  return <section className="professional-profile__hero" aria-labelledby="professional-profile-name">
    <ProfileCover image={loading ? null : cover} />
    <div className="professional-profile__identity">
      <div className="professional-profile__avatar-frame">
        {avatar}
        {loading ? <span className="profile-picture-camera profile-picture-camera--placeholder" /> :
          onPictureSaved && <ProfilePictureEditor picture={picture} account={pictureAccount} onSaved={onPictureSaved} />}
      </div>

      <div className="professional-profile__identity-copy">
        <div className="professional-profile__name-row">
          <h2 id="professional-profile-name"><ProfilePlaceholder loading={loading}>{name}</ProfilePlaceholder></h2>
          <span className="professional-profile__role"><RoleIcon size={15} aria-hidden="true" /><ProfilePlaceholder loading={loading}>{role}</ProfilePlaceholder></span>
        </div>
        <p className="professional-profile__university">
          <Landmark size={19} aria-hidden="true" />
          <ProfilePlaceholder loading={loading}>German University in Cairo</ProfilePlaceholder>
        </p>
      </div>

      <div className="professional-profile__silhouette" aria-hidden="true">
        <TreePine />
        <Landmark />
        <TreePine />
      </div>
    </div>
  </section>;
}

function ProfileInfoCard({ icon: Icon, label, value, action, children, loading }) {
  return <div className="professional-profile__info-card">
    <span className="professional-profile__icon"><Icon size={23} aria-hidden="true" /></span>
    <div className="professional-profile__info-copy">
      <dl>
        <dt><ProfilePlaceholder loading={loading}>{label}</ProfilePlaceholder></dt>
        <dd><ProfilePlaceholder loading={loading}>{value || '—'}</ProfilePlaceholder></dd>
      </dl>
      {children}
    </div>
    {action}
  </div>;
}

function EmailCard({ email, loading }) {
  const [result, setResult] = useState('');
  const copied = result === 'copied';

  async function copyEmail() {
    try {
      await navigator.clipboard.writeText(email);
      setResult('copied');
    } catch {
      setResult('failed');
    }
  }

  return <ProfileInfoCard
    icon={Mail}
    label="GUC email"
    value={email}
    loading={loading}
    action={loading && email ? <span className="professional-profile__copy" /> : email && (
      <Button
        variant="ghost"
        size="icon"
        type="button"
        className="professional-profile__copy"
        aria-label="Copy GUC email"
        title="Copy GUC email"
        onClick={copyEmail}
      >
        {copied ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      </Button>
    )}
  >
    <p className="professional-profile__copy-status" role="status">
      {copied ? 'Email copied.' : result === 'failed' ? 'Could not copy. Select the email to copy it manually.' : ''}
    </p>
  </ProfileInfoCard>;
}

function AcademicTile({ icon: Icon, label, children, loading, wide }) {
  return <div className="professional-profile__academic-tile" data-wide={wide || undefined}>
    <dt><Icon size={16} aria-hidden="true" /><ProfilePlaceholder loading={loading}>{label}</ProfilePlaceholder></dt>
    <dd>{children}</dd>
  </div>;
}

function ProfileAcademicInformation({ academic, loading }) {
  const { studentNumber, studentType, major, currentSemester, academicStanding, scheduleStatus, assignedAdvisor, advising } = academic;
  const standingTone = {
    good_academic_standing: 'processed',
    probation: 'review',
  }[String(academicStanding).toLowerCase()] ?? 'default';

  return <section className="professional-profile__academic" aria-labelledby="professional-profile-academic">
    <header className="professional-profile__academic-heading">
      <span className="professional-profile__icon"><GraduationCap size={23} aria-hidden="true" /></span>
      <div>
        <h2 id="professional-profile-academic"><ProfilePlaceholder loading={loading}>Academic Information</ProfilePlaceholder></h2>
        <p><ProfilePlaceholder loading={loading}>Your current academic and scheduling details.</ProfilePlaceholder></p>
      </div>
    </header>
    <dl className="professional-profile__academic-grid">
      <AcademicTile icon={IdCard} label="Student ID" loading={loading}>
        <ProfilePlaceholder loading={loading}>{loading ? 'Student number' : (studentNumber || '—')}</ProfilePlaceholder>
      </AcademicTile>
      <AcademicTile icon={GraduationCap} label="Student Type" loading={loading}>
        <ProfilePlaceholder loading={loading}>{loading ? 'Classification' : formatProfileValue(studentType)}</ProfilePlaceholder>
      </AcademicTile>
      <AcademicTile icon={BookOpen} label="Major" loading={loading}>
        <ProfilePlaceholder loading={loading}>{loading ? 'Degree program' : (major || '—')}</ProfilePlaceholder>
      </AcademicTile>
      <AcademicTile icon={CalendarDays} label="Current Semester" loading={loading}>
        <ProfilePlaceholder loading={loading}>{loading ? 'Semester' : (currentSemester === '' ? '—' : currentSemester ?? '—')}</ProfilePlaceholder>
      </AcademicTile>
      <AcademicTile icon={GraduationCap} label="Academic Standing" loading={loading}>
        {loading ? <ProfilePlaceholder loading>Academic Standing</ProfilePlaceholder> : academicStanding
          ? <span className={`guc-workflow-badge guc-workflow-badge--${standingTone}`}>{formatProfileValue(academicStanding)}</span>
          : '—'}
      </AcademicTile>
      <AcademicTile icon={CalendarDays} label="Schedule Status" loading={loading}>
        {loading ? <ProfilePlaceholder loading>Schedule Status</ProfilePlaceholder> : scheduleStatus
          ? <ScheduleStatusBadge status={scheduleStatus} />
          : '—'}
      </AcademicTile>
      <AcademicTile icon={UsersRound} label="Assigned Advisor" loading={loading} wide>
        <ProfilePlaceholder loading={loading}>{loading ? 'Advisor Name' : (assignedAdvisor?.fullName ?? 'Not Assigned') || '—'}</ProfilePlaceholder>
      </AcademicTile>
      {advising && <AcademicTile icon={Mail} label="Advisor GUC Email" loading={loading} wide>
        {loading ? <ProfilePlaceholder loading>University email address</ProfilePlaceholder> : assignedAdvisor?.gucEmail
          ? <a href={`mailto:${assignedAdvisor.gucEmail}`}>{assignedAdvisor.gucEmail}</a>
          : '—'}
      </AcademicTile>}
    </dl>
  </section>;
}

const roleIcons = new Map([
  ['COORDINATOR', BriefcaseBusiness],
  ['ADMINISTRATOR', ShieldCheck],
  ['ADVISOR', UsersRound],
  ['STUDENT', GraduationCap],
  ['NORMAL_STUDENT', GraduationCap],
  ['ADVISING_STUDENT', GraduationCap],
]);

function ProfileAbout({ description, loading }) {
  return <section className="professional-profile__about" aria-labelledby="professional-profile-about">
    {!loading && <img src={winterSprig} alt="" width={224} height={124} />}
    <div className="professional-profile__about-copy">
      <h2 id="professional-profile-about"><Info size={19} aria-hidden="true" /> <ProfilePlaceholder loading={loading}>About</ProfilePlaceholder></h2>
      <p><ProfilePlaceholder loading={loading}>{description}</ProfilePlaceholder></p>
    </div>
  </section>;
}

export default function ProfessionalProfile({ name, initials, email, role, roleKey, about, academic, loading = false, cover = campusCover, picture, pictureAccount, onPictureSaved }) {
  const roleIcon = roleIcons.get(roleKey) ?? UserRound;
  return <div className="professional-profile" data-loading={loading || undefined}>
    <header className="professional-profile__heading">
      <p>Your workspace</p>
      <h1 className="sr-only">My Profile</h1>
    </header>

    {loading && <span className="sr-only" role="status" aria-label="Loading your profile">Loading your profile…</span>}

    <div aria-hidden={loading || undefined}>
      <ProfileIdentity name={name} initials={initials} role={role} roleIcon={roleIcon} cover={cover} loading={loading}
        picture={picture} pictureAccount={pictureAccount} onPictureSaved={onPictureSaved} />

      <section className="professional-profile__info" aria-label="Account information">
        <EmailCard key={email} email={email} loading={loading} />
        <ProfileInfoCard icon={roleIcon} label="Role" value={role} loading={loading} />
      </section>

      {academic && <ProfileAcademicInformation academic={academic} loading={loading} />}
      {about && <ProfileAbout description={about} loading={loading} />}
    </div>
  </div>;
}
