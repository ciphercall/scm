import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import QuotationService from "@/services/QuotationService";
import VendorProductScoringService from "@/services/VendorProductScoringService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";
import { toDateOnly, daysBetweenDateOnly, todayDate } from "@/utils/dateOnly";

function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateLabel(value) {
  if (!value) {
    return "Not set";
  }

  return toDateOnly(value);
}

function daysUntil(dateString) {
  if (!dateString) {
    return Number.POSITIVE_INFINITY;
  }

  const diff = daysBetweenDateOnly(todayDate(), dateString);
  return diff === null ? Number.POSITIVE_INFINITY : diff;
}

function SectionCard({ eyebrow, title, description, action, children, className = "" }) {
  return (
    <section className={`rounded-[28px] border border-slate-200/80 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-800 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-700 sm:px-5">
        <div>
          {eyebrow ? <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">{eyebrow}</p> : null}
          <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
          {description ? <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p> : null}
        </div>
        {action}
      </div>
      <div className="px-4 py-4 sm:px-5">{children}</div>
    </section>
  );
}

function RefreshButton({ onClick, syncing, disabled, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-emerald-300 hover:text-emerald-600 disabled:cursor-not-allowed disabled:opacity-50 dark:border-slate-600 dark:bg-slate-800 dark:text-slate-200"
    >
      <Icon icon="heroicons:arrow-path" width={14} className={syncing ? "animate-spin" : ""} />
      {syncing ? "Refreshing..." : label}
    </button>
  );
}

function TopStat({ label, value, hint }) {
  return (
    <div className="rounded-2xl bg-white/[0.08] px-4 py-3 backdrop-blur-sm">
      <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/45">{label}</div>
      <div className="mt-1.5 text-base font-black text-white">{value}</div>
      <div className="mt-1 text-[11px] leading-5 text-white/55">{hint}</div>
    </div>
  );
}

function SidebarRow({ label, value, muted = false }) {
  return (
    <div className="flex items-start justify-between gap-3 text-sm">
      <span className="text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`text-right font-semibold ${muted ? "text-slate-500 dark:text-slate-400" : "text-slate-900 dark:text-slate-100"}`}>{value}</span>
    </div>
  );
}

export default function QuotationDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const scoringServiceRef = useRef(null);
  const [record, setRecord] = useState(null);
  const [scorecards, setScorecards] = useState([]);
  const [scorecardError, setScorecardError] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [scorecardsSyncing, setScorecardsSyncing] = useState(false);
  const [error, setError] = useState("");
  const [awardedItemIds, setAwardedItemIds] = useState([]);

  if (!serviceRef.current) {
    serviceRef.current = new QuotationService();
  }

  if (!scoringServiceRef.current) {
    scoringServiceRef.current = new VendorProductScoringService();
  }

  const quotationService = serviceRef.current;
  const vendorProductScoringService = scoringServiceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.quotation.read], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.quotation.update], user?.permissions || []);
  const canApprove = authorizationService.canRender([permissions.quotation.approve], user?.permissions || []);
  const canReject = authorizationService.canRender([permissions.quotation.reject], user?.permissions || []);
  const canCreatePo = authorizationService.canRender([permissions.purchaseOrder.create], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.quotation.print], user?.permissions || []);

  async function fetchScorecardsForQuotation(nextRecord) {
    if (!(nextRecord?.vendorId && nextRecord?.items?.length)) {
      return [];
    }

    const companyId = nextRecord?.rfq?.companyId || nextRecord?.companyId || user?.companyId || undefined;
    const nextScorecards = await Promise.all(nextRecord.items.map(async (item) => {
      const productId = item.product?.id || item.productId;

      if (!productId) {
        return null;
      }

      const history = await vendorProductScoringService.getScoreHistory(nextRecord.vendorId, productId, {
        companyId,
      });

      const latest = history[0] || null;

      return {
        productId,
        productName: item.productName,
        scorecard: latest,
        history: history.slice(0, 4),
      };
    }));

    return nextScorecards.filter(Boolean);
  }

  async function loadRecord() {
    if (!canRead) {
      setLoading(false);
      setError("");
      setRecord(null);
      setScorecards([]);
      setScorecardError("");
      return;
    }

    setLoading(true);
    setError("");
    setScorecardError("");

    try {
      const nextRecord = await quotationService.getOne(id);
      setRecord(nextRecord);

      try {
        const nextScorecards = await fetchScorecardsForQuotation(nextRecord);
        setScorecards(nextScorecards);
      } catch (scorecardLoadError) {
        setScorecards([]);
        setScorecardError(vendorProductScoringService.getErrorMessage(scorecardLoadError, "Failed to load vendor product scorecards."));
      }
    } catch (err) {
      setError(quotationService.getErrorMessage(err, "Failed to load quotation"));
      setRecord(null);
      setScorecards([]);
      setScorecardError("");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecord();
  }, [canRead, id, user?.companyId]);

  useEffect(() => {
    if (!record?.items?.length) {
      setAwardedItemIds([]);
      return;
    }
    setAwardedItemIds(
      record.items
        .map((item) => Number(item.id))
        .filter((lineId) => Number.isFinite(lineId) && lineId > 0),
    );
  }, [record?.id, record?.items]);

  const syncRecordSections = async () => {
    if (!canRead) {
      return;
    }

    setRecordSyncing(true);
    setError("");

    try {
      const nextRecord = await quotationService.getOne(id);
      setRecord(nextRecord);
    } catch (err) {
      setError(quotationService.getErrorMessage(err, "Failed to refresh quotation details"));
    } finally {
      setRecordSyncing(false);
    }
  };

  const syncScorecardsSection = async () => {
    if (!canRead) {
      return;
    }

    setScorecardsSyncing(true);
    setError("");
    setScorecardError("");

    try {
      const nextRecord = await quotationService.getOne(id);
      setRecord(nextRecord);

      try {
        const nextScorecards = await fetchScorecardsForQuotation(nextRecord);
        setScorecards(nextScorecards);
      } catch (scorecardLoadError) {
        setScorecardError(vendorProductScoringService.getErrorMessage(scorecardLoadError, "Failed to refresh vendor product scorecards."));
      }
    } catch (err) {
      setError(quotationService.getErrorMessage(err, "Failed to refresh quotation scorecard scope"));
    } finally {
      setScorecardsSyncing(false);
    }
  };

  const runAction = async (action, successMessage) => {
    if (!record) {
      return;
    }

    setActionLoading(true);

    try {
      await action();
      toast.success(successMessage);
      await loadRecord();
    } catch (err) {
      toast.error(quotationService.getErrorMessage(err, "Action failed"));
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return <div className="py-20 text-center text-slate-500">Loading quotation...</div>;
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="Quotation access required"
        message="This account does not have quotation read permission, so the live quotation detail screen is hidden."
      />
    );
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">{error || "Record not found."}</div>;
  }

  const validityCountdown = daysUntil(record.validUntil);

  return (
    <div>
      <ScmPageHeader title={record.code} subtitle={`Quotation from ${record.vendorName}`} backLink="/quotations">
        {record.status === "draft" && canUpdate ? (
          <>
            <ScmActionButton icon="heroicons:pencil-square" label="Edit Draft" variant="secondary" onClick={() => navigate(`/quotation-update/${record.id}`)} disabled={actionLoading} />
            <ScmActionButton icon="heroicons:paper-airplane" label={actionLoading ? "Working..." : "Submit Quote"} variant="primary" onClick={() => runAction(() => quotationService.submit(record.id), "Quotation submitted")} disabled={actionLoading} />
          </>
        ) : null}
        {["submitted", "under_review", "shortlisted"].includes(record.status) && canApprove ? (
          <>
            <ScmActionButton
              icon="heroicons:check"
              label={actionLoading ? "Working..." : "Select"}
              variant="primary"
              onClick={() =>
                runAction(() => {
                  if (!awardedItemIds.length) {
                    return Promise.reject(new Error("Select at least one quotation line to award."));
                  }
                  return quotationService.select(record.id, { awardedItemIds });
                }, "Quotation selected and competing quotations rejected")
              }
              disabled={actionLoading}
            />
            {canReject ? (
              <ScmActionButton
                icon="heroicons:x-mark"
                label={actionLoading ? "Working..." : "Reject"}
                variant="danger"
                onClick={() => {
                  const reason = window.prompt("Rejection reason", "") || "";
                  if (!reason.trim()) {
                    return;
                  }
                  runAction(() => quotationService.reject(record.id, { reason }), "Quotation rejected");
                }}
                disabled={actionLoading}
              />
            ) : null}
          </>
        ) : null}
        {record.rfqId ? <ScmActionButton icon="heroicons:scale" label="Compare" variant="info" onClick={() => prefetchNavigate(`/quotation-compare/${record.rfqId}`, { source: "action-button" })} /> : null}
        {record.status === "selected" && canCreatePo ? <ScmActionButton icon="heroicons:document-plus" label="Create PO" variant="primary" onClick={() => navigate(`/purchase-order-create?quotationId=${record.id}`)} /> : null}
        {canPrint ? <ScmActionButton icon="heroicons:printer" label="Print" variant="secondary" /> : null}
      </ScmPageHeader>

      {error ? (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-red-200 bg-gradient-to-r from-red-50 to-rose-50 px-4 py-3 shadow-sm dark:border-red-900/50 dark:from-red-950/40 dark:to-rose-950/40">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-600 dark:bg-red-900/50 dark:text-red-300">
            <Icon icon="heroicons:exclamation-circle" width={14} />
          </span>
          <p className="text-sm font-medium text-red-700 dark:text-red-200">{error}</p>
        </div>
      ) : null}

      {!error && scorecardError ? (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-amber-200 bg-gradient-to-r from-amber-50 to-yellow-50 px-4 py-3 shadow-sm dark:border-amber-900/50 dark:from-amber-950/40 dark:to-yellow-950/40">
          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-600 dark:bg-amber-900/50 dark:text-amber-300">
            <Icon icon="heroicons:exclamation-triangle" width={14} />
          </span>
          <p className="text-sm font-medium text-amber-700 dark:text-amber-200">{scorecardError}</p>
        </div>
      ) : null}

      <div className="mb-5 rounded-[32px] bg-slate-900 px-5 py-5 text-white shadow-sm sm:px-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-3xl">
            <p className="text-[10px] font-bold uppercase tracking-[0.3em] text-white/45">Quotation Snapshot</p>
            <h2 className="mt-2 text-2xl font-black tracking-tight">{record.vendorName}</h2>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-white/65">
              RFQ reference {record.rfqRef || "not linked"}. This view keeps the commercial outcome, procurement actions, and vendor product scorecards in a single compact decision surface.
            </p>
          </div>
          <div className="rounded-full border border-white/10 bg-white/5 px-3 py-1.5">
            <ScmStatusBadge status={record.status} />
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <TopStat label="Grand Total" value={formatCurrency(record.totalAmount)} hint={`${record.currency || "BDT"} commercial total`} />
          <TopStat label="Lead Time" value={record.leadTimeDays ? `${record.leadTimeDays}d` : "Open"} hint={record.deliveryTerms || "Delivery terms not provided"} />
          <TopStat label="Validity" value={Number.isFinite(validityCountdown) ? `${validityCountdown}d` : "Open"} hint={`Valid until ${formatDateLabel(record.validUntil)}`} />
          <TopStat label="Ranking" value={record.rank || "—"} hint={record.totalScore ? `Total score ${record.totalScore}` : "No scoring result returned"} />
        </div>
      </div>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.55fr)_340px]">
        <div className="space-y-5">
          <SectionCard
            eyebrow="Overview"
            title="Commercial and sourcing snapshot"
            description="Key quotation terms plus procurement alignment data for this vendor response."
            action={<RefreshButton onClick={syncRecordSections} syncing={recordSyncing} disabled={actionLoading} label="Refresh details" />}
          >
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <SidebarRow label="Quotation code" value={record.code || "—"} muted={!record.code} />
              <SidebarRow label="Vendor" value={record.vendorName || "—"} muted={!record.vendorName} />
              <SidebarRow label="RFQ reference" value={record.rfqRef || "—"} muted={!record.rfqRef} />
              <SidebarRow label="Date received" value={formatDateLabel(record.date)} />
              <SidebarRow label="Valid until" value={formatDateLabel(record.validUntil)} />
              <SidebarRow label="Currency" value={record.currency || "BDT"} />
              <SidebarRow label="Payment terms" value={record.paymentTerms || "Net 30"} muted={!record.paymentTerms} />
              <SidebarRow label="Delivery terms" value={record.deliveryTerms || "Ex Works"} muted={!record.deliveryTerms} />
              <SidebarRow label="Lead time" value={record.leadTimeDays ? `${record.leadTimeDays} days` : "—"} muted={!record.leadTimeDays} />
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Quoted Lines"
            title="Itemized vendor pricing"
            description="Requested products, commercial values, and vendor notes for each quoted line."
            action={<RefreshButton onClick={syncRecordSections} syncing={recordSyncing} disabled={actionLoading} label="Refresh lines" />}
          >
            {record.items?.length ? (
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead>
                    <tr className="border-b border-slate-200 text-left text-xs font-semibold uppercase tracking-[0.18em] text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      <th className="px-3 py-3 w-10">Award</th>
                      <th className="px-3 py-3">Product</th>
                      <th className="px-3 py-3">Warranty Days</th>
                      <th className="px-3 py-3">Qty</th>
                      <th className="px-3 py-3">Unit Price</th>
                      <th className="px-3 py-3">Amount</th>
                      <th className="px-3 py-3">Lead Time</th>
                      <th className="px-3 py-3">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-700">
                    {record.items.map((item, index) => {
                      const lineId = Number(item.id);
                      const canPickLines = canApprove && ["submitted", "under_review", "shortlisted"].includes(record.status);
                      const checked = awardedItemIds.includes(lineId);
                      return (
                      <tr key={`${item.productId || item.productName || "item"}-${index}`}>
                        <td className="px-3 py-3 align-top">
                          {canPickLines && Number.isFinite(lineId) && lineId > 0 ? (
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(event) => {
                                setAwardedItemIds((prev) => {
                                  if (event.target.checked) {
                                    return [...new Set([...prev, lineId])];
                                  }
                                  return prev.filter((id) => id !== lineId);
                                });
                              }}
                            />
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <div className="font-semibold text-slate-900 dark:text-slate-100">{item.productName || "Unnamed product"}</div>
                          <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{item.uom || "Unit not set"}</div>
                        </td>
                        <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{item.warrantyDays || "—"}</td>
                        <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{item.quantity || "—"}</td>
                        <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{formatCurrency(item.unitPrice)}</td>
                        <td className="px-3 py-3 font-semibold text-slate-900 dark:text-slate-100">{formatCurrency(item.amount)}</td>
                        <td className="px-3 py-3 text-slate-700 dark:text-slate-300">{item.leadTimeDays ? `${item.leadTimeDays} days` : record.leadTimeDays ? `${record.leadTimeDays} days` : "—"}</td>
                        <td className="px-3 py-3 text-xs leading-5 text-slate-500 dark:text-slate-400">{item.remarks || item.specifications || "No line notes"}</td>
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No quoted items are available for this quotation.
              </div>
            )}
          </SectionCard>

          <SectionCard
            eyebrow="Scorecards"
            title="Vendor product scorecards"
            description="Latest product-level history and factor breakdowns for the responding vendor."
            action={<RefreshButton onClick={syncScorecardsSection} syncing={scorecardsSyncing} disabled={actionLoading} label="Refresh scorecards" />}
          >
            <div className="grid gap-4 lg:grid-cols-2">
              {scorecards.map((entry) => (
                <div key={entry.productId} className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                  <div className="mb-3 flex items-start justify-between gap-3">
                    <div>
                      <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">{entry.productName}</h4>
                      <p className="text-xs text-slate-500 dark:text-slate-400">{entry.scorecard?.scoreDate ? `Scored on ${entry.scorecard.scoreDate}` : "No live scorecard returned yet"}</p>
                    </div>
                    <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200">
                      {entry.scorecard ? entry.scorecard.totalScore : "-"}
                    </span>
                  </div>

                  {entry.history.length ? (
                    <div className="mb-3 flex flex-wrap gap-2">
                      {entry.history.map((historyPoint) => (
                        <span key={historyPoint.id || `${historyPoint.scoreDate}-${historyPoint.totalScore}`} className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-700 shadow-sm dark:bg-slate-800 dark:text-slate-200">
                          {historyPoint.scoreDate || "-"}: {historyPoint.totalScore}
                        </span>
                      ))}
                    </div>
                  ) : null}

                  {entry.scorecard?.factors?.length ? (
                    <div className="space-y-2">
                      {entry.scorecard.factors.map((factor) => (
                        <div key={factor.code} className="rounded-xl border border-slate-100 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-800">
                          <div className="flex items-center justify-between gap-3 text-sm">
                            <span className="font-medium text-slate-700 dark:text-slate-200">{factor.name}</span>
                            <span className="text-slate-900 dark:text-slate-100">{factor.score}</span>
                          </div>
                          <div className="mt-1 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
                            <span>Weight {factor.weight}%</span>
                            <span>{factor.rawValue ? `Raw ${factor.rawValue}` : ""}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-xl border border-dashed border-slate-300 px-3 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      No factor rows are available for this product yet.
                    </div>
                  )}
                </div>
              ))}

              {!scorecards.length ? (
                <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-300">
                  No live vendor-product scorecards are available for this quotation yet.
                </div>
              ) : null}
            </div>
          </SectionCard>

          {(record.notes || record.evaluationRemarks) ? (
            <SectionCard
              eyebrow="Notes"
              title="Vendor and evaluation notes"
              description="Captured remarks from the vendor and any procurement evaluation notes currently returned by the API."
              action={<RefreshButton onClick={syncRecordSections} syncing={recordSyncing} disabled={actionLoading} label="Refresh notes" />}
            >
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/60">
                  <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">Vendor Notes</div>
                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{record.notes || "No vendor notes provided."}</p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-4 dark:bg-slate-900/60">
                  <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">Evaluation Notes</div>
                  <p className="mt-2 text-sm leading-6 text-slate-600 dark:text-slate-300">{record.evaluationRemarks || "No evaluation notes returned yet."}</p>
                </div>
              </div>
            </SectionCard>
          ) : null}
        </div>

        <div className="space-y-5 xl:sticky xl:top-6 xl:self-start">
          <SectionCard eyebrow="Decision Rail" title="Procurement actions" description="Current state, next step, and route-level actions for this quotation.">
            <div className="space-y-3">
              <SidebarRow label="Status" value={record.status || "—"} muted={!record.status} />
              <SidebarRow label="Rank" value={record.rank || "—"} muted={!record.rank} />
              <SidebarRow label="Total score" value={record.totalScore || "—"} muted={!record.totalScore} />
              <SidebarRow label="RFQ compare" value={record.rfqId ? "Available" : "Not linked"} muted={!record.rfqId} />
              <SidebarRow label="Purchase order" value={record.status === "selected" ? "Can create PO" : "Pending selection"} muted={record.status !== "selected"} />
            </div>
          </SectionCard>

          <SectionCard eyebrow="Financials" title="Commercial summary" description="Fast-read breakdown for buyer review and approval decisions.">
            <div className="space-y-3">
              <div className="rounded-2xl bg-emerald-50 px-3 py-3 dark:bg-emerald-900/20">
                <SidebarRow label="Subtotal" value={formatCurrency(record.subtotal || record.totalAmount)} />
              </div>
              <div className="rounded-2xl bg-sky-50 px-3 py-3 dark:bg-sky-900/20">
                <SidebarRow label="Tax amount" value={formatCurrency(record.taxAmount)} muted={!record.taxAmount} />
              </div>
              <div className="rounded-2xl bg-slate-900 px-3 py-3 dark:bg-slate-950">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-sm text-white/70">Grand total</span>
                  <span className="text-right text-base font-black text-white">{formatCurrency(record.totalAmount)}</span>
                </div>
              </div>
              <div className="rounded-2xl border border-slate-200/80 px-3 py-3 dark:border-slate-700/80">
                <SidebarRow label="Quote date" value={formatDateLabel(record.date)} />
                <div className="mt-3">
                  <SidebarRow label="Valid until" value={formatDateLabel(record.validUntil)} muted={!record.validUntil} />
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard eyebrow="Vendor Snapshot" title="Supplier context" description="Commercial and sourcing context for the responding vendor.">
            <div className="space-y-3">
              <SidebarRow label="Vendor" value={record.vendorName || "—"} muted={!record.vendorName} />
              <SidebarRow label="Payment terms" value={record.paymentTerms || "Net 30"} muted={!record.paymentTerms} />
              <SidebarRow label="Delivery terms" value={record.deliveryTerms || "Ex Works"} muted={!record.deliveryTerms} />
              <SidebarRow label="Lead time" value={record.leadTimeDays ? `${record.leadTimeDays} days` : "—"} muted={!record.leadTimeDays} />
              <SidebarRow label="Scorecards returned" value={scorecards.length} muted={!scorecards.length} />
            </div>
          </SectionCard>
        </div>
      </div>
    </div>
  );
}