
import { useEffect, useState } from "react";
import { ClipboardList, RefreshCw } from "lucide-react";

import {
  getMandatoryCourseRemovalRequests,
} from "../api/mandatoryCourseRemovals.js";

import RemovalDecisionDialog from "../components/mandatory-removals/RemovalDecisionDialog.jsx";

import { Button } from "../components/ui/button.jsx";

import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "../components/ui/table.jsx";

const PAGE_SIZE = 20;

function dateInCairo(value) {
  if (!value) return "—";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "—";

  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Africa/Cairo",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

function Status({ value }) {
  const styles = {
    PENDING: "bg-[#FFF3D7] text-[#B45309]",
    APPROVED: "bg-[#EAF3ED] text-[#2D5A43]",
    REJECTED: "bg-[#FDE8E8] text-[#9B2226]",
  };

  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${
        styles[value] ?? "bg-[#EADACD] text-[#52494B]"
      }`}
    >
      {value
        ? value.charAt(0) + value.slice(1).toLowerCase()
        : "Unknown"}
    </span>
  );
}

export default function CoordinatorMandatoryRemovalRequestsPage() {
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [data, setData] = useState([]);

  const [meta, setMeta] = useState({
    page: 1,
    pageSize: PAGE_SIZE,
    total: 0,
    totalPages: 0,
  });

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [selectedRequest, setSelectedRequest] = useState(null);
  const [selectedDecision, setSelectedDecision] = useState(null);

  function openDecision(request, decision) {
    setSelectedRequest(request);
    setSelectedDecision(decision);
    setSuccess("");
  }

  function closeDecision() {
    setSelectedRequest(null);
    setSelectedDecision(null);
  }

  function handleDecisionSuccess() {
    const message =
      selectedDecision === "APPROVED"
        ? "Removal request approved successfully."
        : "Removal request rejected successfully.";

    closeDecision();
    setSuccess(message);
    setReload((value) => value + 1);
  }

  useEffect(() => {
    const controller = new AbortController();

    async function loadRequests() {
      setLoading(true);
      setError("");

      try {
        const result =
          await getMandatoryCourseRemovalRequests(
            { page, pageSize: PAGE_SIZE },
            { signal: controller.signal }
          );

        if (controller.signal.aborted) return;

        setData(result.data ?? []);

        setMeta(
          result.meta ?? {
            page,
            pageSize: PAGE_SIZE,
            total: 0,
            totalPages: 0,
          }
        );
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(
            err.response?.data?.error?.message ??
              err.message ??
              "Unable to load requests."
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    loadRequests();

    return () => controller.abort();
  }, [page, reload]);

  return (
    <section
      className="space-y-6"
      aria-labelledby="removal-heading"
    >
      <header className="border-b border-[#EADACD] pb-5">
        <p className="mb-2 text-xs font-bold uppercase tracking-[0.16em] text-[#7A1C19]">
          Coordinator · Academic Requests
        </p>

        <h1
          id="removal-heading"
          className="text-3xl font-semibold tracking-tight text-[#2D1E20]"
        >
          Mandatory Course Removal Requests
        </h1>

        <p className="mt-2 text-sm text-[#52494B]">
          Review requests submitted by academic advisors and
          approve or reject pending requests.
        </p>
      </header>

      {success && (
        <div
          role="status"
          className="rounded-lg border border-[#2D5A43]/20 bg-[#EAF3ED] p-4 text-sm text-[#2D5A43]"
        >
          {success}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-[#EADACD] bg-white shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EADACD] px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-[#F8F4EE] p-2 text-[#7A1C19]">
              <ClipboardList size={19} />
            </div>

            <div>
              <h2 className="font-semibold text-[#2D1E20]">
                All Requests
              </h2>

              <p className="text-xs text-[#52494B]">
                {meta.total} request
                {meta.total === 1 ? "" : "s"} recorded
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => {
              setSuccess("");
              setReload((value) => value + 1);
            }}
          >
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>

        {error && (
          <div
            role="alert"
            className="m-5 rounded-lg border border-[#9B2226]/30 bg-[#FDE8E8] p-4 text-sm text-[#9B2226]"
          >
            {error}
          </div>
        )}

        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="bg-[#F8F4EE]">
                <TableHead className="pl-5">
                  Student ID
                </TableHead>

                <TableHead>Student Name</TableHead>
                <TableHead>Course</TableHead>
                <TableHead>Requested By</TableHead>
                <TableHead>Submitted (Cairo)</TableHead>
                <TableHead>Status</TableHead>

                <TableHead className="pr-5 text-right">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-12 text-center text-[#52494B]"
                  >
                    Loading requests…
                  </TableCell>
                </TableRow>
              ) : data.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={7}
                    className="py-12 text-center text-[#52494B]"
                  >
                    No mandatory course removal requests found.
                  </TableCell>
                </TableRow>
              ) : (
                data.map((item) => (
                  <TableRow
                    key={item.id}
                    className="hover:bg-[#F8F4EE]/70"
                  >
                    <TableCell className="pl-5 font-medium text-[#2D1E20]">
                      {item.studentNumber ?? "—"}
                    </TableCell>

                    <TableCell>
                      {item.studentName ?? "—"}
                    </TableCell>

                    <TableCell>
                      <span className="font-semibold text-[#2D1E20]">
                        {item.courseCode ?? "—"}
                      </span>

                      <span className="block text-xs text-[#52494B]">
                        {item.courseName ?? ""}
                      </span>
                    </TableCell>

                    <TableCell>
                      <span>
                        {item.requestedBy ?? "—"}
                      </span>

                      <span className="block text-xs text-[#52494B]">
                        {item.requestedByEmail ?? ""}
                      </span>
                    </TableCell>

                    <TableCell className="whitespace-nowrap text-[#52494B]">
                      {dateInCairo(item.submittedAt)}
                    </TableCell>

                    <TableCell>
                      <Status value={item.status} />
                    </TableCell>

                    <TableCell className="pr-5">
                      {item.status === "PENDING" ? (
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            className="border-[#2D5A43] text-[#2D5A43]"
                            onClick={() =>
                              openDecision(item, "APPROVED")
                            }
                          >
                            Approve
                          </Button>

                          <Button
                            size="sm"
                            variant="outline"
                            className="border-[#9B2226] text-[#9B2226]"
                            onClick={() =>
                              openDecision(item, "REJECTED")
                            }
                          >
                            Reject
                          </Button>
                        </div>
                      ) : (
                        <span className="text-xs text-[#52494B]">
                          Processed
                        </span>
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EADACD] px-5 py-4 text-sm text-[#52494B]">
          <span>
            {meta.total
              ? `${(page - 1) * PAGE_SIZE + 1}–${Math.min(
                  page * PAGE_SIZE,
                  meta.total
                )} of ${meta.total}`
              : "0 requests"}
          </span>

          <div className="flex items-center gap-3">
            <span>
              Page {page} of{" "}
              {Math.max(1, meta.totalPages)}
            </span>

            <Button
              variant="outline"
              size="sm"
              disabled={loading || page <= 1}
              onClick={() =>
                setPage((value) => value - 1)
              }
            >
              Previous
            </Button>

            <Button
              variant="outline"
              size="sm"
              disabled={
                loading || page >= meta.totalPages
              }
              onClick={() =>
                setPage((value) => value + 1)
              }
            >
              Next
            </Button>
          </div>
        </footer>
      </div>

      {selectedRequest && (
        <RemovalDecisionDialog
          key={`${selectedRequest.id}-${selectedDecision}`}
          request={selectedRequest}
          decision={selectedDecision}
          onClose={closeDecision}
          onSuccess={handleDecisionSuccess}
        />
      )}
    </section>
  );
}
