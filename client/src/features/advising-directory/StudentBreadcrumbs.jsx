import { Link } from 'react-router-dom';

export function StudentBreadcrumbs({
    directoryPath,
    onDirectoryClick,
    studentName,
    studentPath,
    currentPage = 'Academic Records',
}) {
    const label = studentName || 'Student Details';

    return (
        <nav className="student-breadcrumbs" aria-label="Breadcrumb">
            {directoryPath ? (
                <Link to={directoryPath}>Students</Link>
            ) : (
                <button type="button" onClick={onDirectoryClick}>
                    Students
                </button>
            )}

            <span aria-hidden="true">/</span>

            {studentPath ? (
                <>
                    <Link to={studentPath}>{label}</Link>
                    <span aria-hidden="true">/</span>
                    <span aria-current="page">{currentPage}</span>
                </>
            ) : (
                <span aria-current="page">{label}</span>
            )}
        </nav>
    );
}