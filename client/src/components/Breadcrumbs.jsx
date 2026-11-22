
import { Link } from 'react-router-dom';

export function Breadcrumbs({ items, className = '' }) {
  return (
    <nav
      className={`student-breadcrumbs ${className}`.trim()}
      aria-label="Breadcrumb"
    >
      {items.map((item, index) => (
        <FragmentItem
          key={`${item.label}-${index}`}
          item={item}
          showSeparator={index > 0}
          isLast={index === items.length - 1}
        />
      ))}
    </nav>
  );
}

function FragmentItem({ item, showSeparator, isLast }) {
  return (
    <>
      {showSeparator && (
        <span aria-hidden="true">/</span>
      )}

      {isLast ? (
        <span aria-current="page">{item.label}</span>
      ) : item.to ? (
        <Link to={item.to} state={item.state}>{item.label}</Link>
      ) : item.onClick ? (
        <button type="button" onClick={item.onClick}>
          {item.label}
        </button>
      ) : (
        <span>{item.label}</span>
      )}
    </>
  );
}
