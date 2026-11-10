
import { Eye } from "lucide-react";
import { Link } from "react-router-dom";

export default function StudentViewButton({ to }) {
  return (
    <Link to={to} className="guc-student-view-button">
      <Eye size={17} strokeWidth={2.3} />
      <span>View</span>
    </Link>
  );
}
