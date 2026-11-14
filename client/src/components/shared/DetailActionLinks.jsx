import { Link } from "react-router-dom";

export default function DetailActionLinks({ actions }) {
  if (actions.length === 0) return null;

  return (
    <div className="student-details-actions">
      {actions.map(({ label, to, state, primary }) => (
        <Link
          key={typeof to === "string" ? to : to.pathname}
          to={to}
          state={state}
          className={primary ? "student-details-primary" : "student-details-secondary"}
        >
          {label}
        </Link>
      ))}
    </div>
  );
}
