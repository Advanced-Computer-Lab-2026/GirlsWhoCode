/** Two-pane list/detail shell shared by features that use a master-detail workflow. */
export default function MasterDetailLayout({ master, detail, className = "" }) {
  return (
    <div className={`acl-master-detail-layout ${className}`}>
      <div className="acl-master-detail-layout__master">{master}</div>
      <div className="acl-master-detail-layout__detail">{detail}</div>
    </div>
  );
}
