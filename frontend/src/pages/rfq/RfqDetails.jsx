import React, { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useSelector } from "react-redux";
import { Icon } from "@iconify/react";
import { toast } from "react-toastify";
import { ScmAccessScopeNotice, ScmPageHeader, ScmStatusBadge } from "@/components/scm";
import { toDateOnly, toLocalDate, todayDate, daysBetweenDateOnly } from "@/utils/dateOnly";
import { ScmActionButton } from "@/components/scm/ScmActionBar";
import permissions from "@/constant/permissions";
import AuthorizationService from "@/services/AuthorizationService";
import RfqService from "@/services/RfqService";
import VendorProductScoringService from "@/services/VendorProductScoringService";
import usePrefetchNavigate from "@/prefetch/usePrefetchNavigate";

function formatCurrency(value) {
  return `৳${Number(value || 0).toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function formatDateLabel(value) {
  return value ? toDateOnly(value, "MMM D, YYYY") : "Not set";
}

function daysUntil(dateString) {
  if (!dateString) {
    return Number.POSITIVE_INFINITY;
  }

  const days = daysBetweenDateOnly(todayDate(), dateString);
  return days === null ? Number.POSITIVE_INFINITY : days;
}

function getVendorNames(record) {
  if (record?.invitedVendorNames?.length) {
    return record.invitedVendorNames;
  }

  if (record?.vendors?.length) {
    return record.vendors
      .map((vendor) => vendor?.name || vendor?.vendorName || vendor?.vendor?.name || vendor?.vendor?.companyName)
      .filter(Boolean);
  }

  return [];
}

function getItemProductName(item) {
  return item?.productName || item?.product?.productName || item?.product?.name || item?.productId || "-";
}

function SectionCard({ eyebrow, title, description, action, children, className = "" }) {
  return (
    <section className={`rounded-[28px] border border-slate-200/80 bg-white shadow-sm dark:border-slate-700/70 dark:bg-slate-800 ${className}`}>
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-4 py-3 dark:border-slate-700 sm:px-5">
        <div>
          {eyebrow && <p className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">{eyebrow}</p>}
          <h3 className="mt-1 text-sm font-bold text-slate-900 dark:text-slate-100">{title}</h3>
          {description && <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">{description}</p>}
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

export default function RfqDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const prefetchNavigate = usePrefetchNavigate();
  const { user } = useSelector((state) => state.auth);
  const serviceRef = useRef(null);
  const scoringServiceRef = useRef(null);
  const [record, setRecord] = useState(null);
  const [scorecardsByProduct, setScorecardsByProduct] = useState([]);
  const [scorecardError, setScorecardError] = useState("");
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState(false);
  const [recordSyncing, setRecordSyncing] = useState(false);
  const [scorecardsSyncing, setScorecardsSyncing] = useState(false);
  const [error, setError] = useState("");

  if (!serviceRef.current) {
    serviceRef.current = new RfqService();
  }

  if (!scoringServiceRef.current) {
    scoringServiceRef.current = new VendorProductScoringService();
  }

  const rfqService = serviceRef.current;
  const vendorProductScoringService = scoringServiceRef.current;
  const authorizationService = useMemo(() => new AuthorizationService(), []);
  const canRead = authorizationService.canRender([permissions.rfq.read], user?.permissions || []);
  const canReadPrice = authorizationService.canRender([permissions.rfq.read_price], user?.permissions || []);
  const canUpdate = authorizationService.canRender([permissions.rfq.update], user?.permissions || []);
  const canSubmit = authorizationService.canRender([permissions.rfq.submit], user?.permissions || []);
  const canClose = authorizationService.canRender([permissions.rfq.close], user?.permissions || []);
  const canCancel = authorizationService.canRender([permissions.rfq.cancel], user?.permissions || []);
  const canCreateQuotation = authorizationService.canRender([permissions.quotation.create], user?.permissions || []);
  const canReadQuotation = authorizationService.canRender([permissions.quotation.read], user?.permissions || []);
  const canPrint = authorizationService.canRender([permissions.rfq.print], user?.permissions || []);

  async function fetchScorecardsForRecord(nextRecord) {
    const scopeVendorIds = new Set([
      ...(nextRecord?.vendors || []).map((vendor) => Number(vendor.vendorId || vendor.id)).filter(Boolean),
      ...(nextRecord?.quotations || []).map((quotation) => Number(quotation.vendorId)).filter(Boolean),
    ]);
    const resolvedCompanyId = Number(nextRecord?.companyId || user?.companyId || 0);
    const companyId = resolvedCompanyId > 0 ? resolvedCompanyId : undefined;

    if (!nextRecord?.items?.length) {
      return [];
    }

    const nextScorecards = await Promise.all(nextRecord.items.map(async (item) => {
      const productId = item.product?.id || item.productId;

      if (!productId) {
        return null;
      }

      const scorecards = await vendorProductScoringService.getByProduct(productId, {
        companyId,
      });

      return {
        productId,
        productName: getItemProductName(item),
        vendorScorecards: vendorProductScoringService
          .latestScorecards(scorecards)
          .filter((entry) => scopeVendorIds.has(Number(entry.vendorId)))
          .sort((left, right) => right.totalScore - left.totalScore),
      };
    }));

    return nextScorecards.filter(Boolean);
  }

  async function loadRecord() {
    if (!canRead) {
      setLoading(false);
      setError("");
      setRecord(null);
      setScorecardsByProduct([]);
      setScorecardError("");
      return;
    }

    setLoading(true);
    setError("");
    setScorecardError("");

    try {
      const nextRecord = await rfqService.getOne(id);
      setRecord(nextRecord);

      try {
        const nextScorecards = await fetchScorecardsForRecord(nextRecord);
        setScorecardsByProduct(nextScorecards);
      } catch (scorecardLoadError) {
        setScorecardsByProduct([]);
        setScorecardError(vendorProductScoringService.getErrorMessage(scorecardLoadError, "Failed to load vendor product scorecards."));
      }
    } catch (err) {
      setError(rfqService.getErrorMessage(err, "Failed to load RFQ"));
      setRecord(null);
      setScorecardsByProduct([]);
      setScorecardError("");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadRecord();
  }, [canRead, id, user?.companyId]);

  const syncRecordSections = async () => {
    if (!canRead) {
      return;
    }

    setRecordSyncing(true);
    setError("");

    try {
      const nextRecord = await rfqService.getOne(id);
      setRecord(nextRecord);
    } catch (err) {
      setError(rfqService.getErrorMessage(err, "Failed to refresh RFQ details"));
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
      const nextRecord = await rfqService.getOne(id);
      setRecord(nextRecord);

      try {
        const nextScorecards = await fetchScorecardsForRecord(nextRecord);
        setScorecardsByProduct(nextScorecards);
      } catch (scorecardLoadError) {
        setScorecardError(vendorProductScoringService.getErrorMessage(scorecardLoadError, "Failed to refresh vendor product scorecards."));
      }
    } catch (err) {
      setError(rfqService.getErrorMessage(err, "Failed to refresh RFQ scorecard scope"));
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
      toast.error(rfqService.getErrorMessage(err, "Action failed"));
    } finally {
      setActionLoading(false);
    }
  };

  const invitedVendorNames = useMemo(() => getVendorNames(record), [record]);
  const responseCount = Number(record?.responsesReceived || 0);
  const invitedCount = Number(record?.vendorsInvited || invitedVendorNames.length || 0);
  const pendingResponseCount = Math.max(invitedCount - responseCount, 0);
  const responseRate = invitedCount ? `${Math.round((responseCount / invitedCount) * 100)}%` : "0%";
  const deadlineWindow = daysUntil(record?.deadline);

  const topScorecard = useMemo(() => {
    const allScores = scorecardsByProduct.flatMap((entry) =>
      entry.vendorScorecards.map((scorecard) => ({
        ...scorecard,
        productName: entry.productName,
      }))
    );

    allScores.sort((left, right) => right.totalScore - left.totalScore);
    return allScores[0] || null;
  }, [scorecardsByProduct]);

  const noteSections = useMemo(() => {
    if (!record) {
      return [];
    }

    const sections = [
      { key: "description", title: "Description", type: "text", value: record.description },
      { key: "instructions", title: "Instructions", type: "text", value: record.instructions },
      { key: "terms", title: "Terms and Conditions", type: "list", value: record.termsConditions || [] },
      { key: "delivery", title: "Delivery Terms", type: "list", value: record.deliveryTerms || [] },
      { key: "payment", title: "Payment Terms", type: "list", value: record.paymentTerms || [] },
    ];

    return sections.filter((section) => (section.type === "list" ? section.value.length : Boolean(section.value)));
  }, [record]);

  if (loading) {
    return <div className="py-20 text-center text-slate-500">Loading RFQ...</div>;
  }

  if (!canRead) {
    return (
      <ScmAccessScopeNotice
        title="RFQ access required"
        message="This account does not have RFQ read permission, so the live RFQ detail screen is hidden."
      />
    );
  }

  if (!record) {
    return <div className="py-20 text-center text-slate-500">{error || "Record not found."}</div>;
  }

  return (
    <div className="space-y-4 pb-16">
      <ScmPageHeader title={record.code} subtitle={record.title || "RFQ detail workspace"} backLink="/rfqs">
        {record.status === "draft" && canSubmit && (
          <ScmActionButton icon="heroicons:paper-airplane" label={actionLoading ? "Working..." : "Send to Vendors"} variant="primary" onClick={() => runAction(() => rfqService.send(record.id), "RFQ sent to vendors")} disabled={actionLoading} />
        )}
        {["sent", "quotations_received"].includes(record.status) && canCreateQuotation && (
          <ScmActionButton icon="heroicons:document-plus" label="Capture Quotation" variant="info" onClick={() => navigate(`/quotation-create?rfqId=${record.id}`)} />
        )}
        {["sent", "quotations_received", "under_evaluation", "evaluated"].includes(record.status) && canReadQuotation && (
          <ScmActionButton icon="heroicons:arrow-path" label="Compare Responses" variant="info" onClick={() => prefetchNavigate(`/quotation-compare/${record.id}`, { source: "action-button" })} />
        )}
        {!["closed", "cancelled"].includes(record.status) && canCancel && (
          <ScmActionButton icon="heroicons:no-symbol" label={actionLoading ? "Working..." : "Cancel"} variant="warning" onClick={() => runAction(() => rfqService.cancel(record.id), "RFQ cancelled")} disabled={actionLoading} />
        )}
        {!["closed", "cancelled"].includes(record.status) && record.status !== "draft" && canClose && (
          <ScmActionButton icon="heroicons:lock-closed" label={actionLoading ? "Working..." : "Close"} variant="secondary" onClick={() => runAction(() => rfqService.close(record.id), "RFQ closed")} disabled={actionLoading} />
        )}
        {canPrint && <ScmActionButton icon="heroicons:printer" label="Print" variant="secondary" />}
      </ScmPageHeader>

      {error && (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-200">
          {error}
        </div>
      )}

      {!error && scorecardError && (
        <div className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-700 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-200">
          {scorecardError}
        </div>
      )}

      <section className="overflow-hidden rounded-[30px] bg-[radial-gradient(circle_at_top_left,_rgba(14,165,233,0.24),_transparent_28%),linear-gradient(145deg,_rgba(2,6,23,1),_rgba(15,23,42,0.98),_rgba(30,64,175,0.88))] p-5 shadow-[0_25px_50px_-30px_rgba(15,23,42,0.75)]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-sky-300">RFQ Summary</p>
            <h2 className="mt-1 text-lg font-black tracking-tight text-white">{record.code}</h2>
            <p className="mt-1 max-w-2xl text-sm text-white/65">
              {record.title || "Vendor quotation request"}
            </p>
          </div>

          <div className="flex flex-col items-end gap-2 rounded-2xl bg-white/[0.08] px-4 py-3 backdrop-blur-sm">
            <span className="text-[10px] font-bold uppercase tracking-[0.24em] text-white/45">Current Status</span>
            <ScmStatusBadge status={record.status} className="!bg-white/15 !text-white !border-white/20" />
          </div>
        </div>

        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <TopStat label="Responses" value={`${responseCount}/${invitedCount}`} hint="vendors answered vs invited" />
          <TopStat label="Deadline" value={formatDateLabel(record.deadline)} hint={Number.isFinite(deadlineWindow) ? (deadlineWindow < 0 ? `${Math.abs(deadlineWindow)} days overdue` : `${deadlineWindow} days remaining`) : "deadline not set"} />
          {canReadPrice && (
                  <>
          <TopStat label="Estimate" value={formatCurrency(record.estimatedTotal || 0)} hint="RFQ item estimate" />
          </>
          )}
          <TopStat label="Items" value={record.items?.length || 0} hint="requested line items" />
          <TopStat label="Best Score" value={topScorecard ? topScorecard.totalScore : "-"} hint={topScorecard ? `${topScorecard.vendorName} on ${topScorecard.productName}` : "no scorecards yet"} />
        </div>
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="space-y-4">
          <SectionCard
            eyebrow="Suppliers"
            title="Invited vendor roster"
            description="A compact view of the vendor pool currently attached to this RFQ."
            action={<RefreshButton onClick={syncRecordSections} syncing={recordSyncing} disabled={actionLoading} label="Refresh vendors" />}
          >
            {invitedVendorNames.length ? (
              <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
                {invitedVendorNames.map((name) => (
                  <div key={name} className="rounded-2xl border border-slate-200/80 bg-slate-50/80 px-3 py-3 dark:border-slate-700 dark:bg-slate-900/40">
                    <div className="flex items-center gap-2">
                      <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 dark:bg-emerald-900/30 dark:text-emerald-200">
                        <Icon icon="heroicons:building-storefront" width={16} />
                      </div>
                      <div className="min-w-0">
                        <div className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">{name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">Invited supplier</div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No invited vendor names are available on this RFQ yet.
              </div>
            )}
          </SectionCard>

          <SectionCard
            eyebrow="Items"
            title="Requested item deck"
            description="Compact item details with quantities, estimates, and technical notes."
            action={<RefreshButton onClick={syncRecordSections} syncing={recordSyncing} disabled={actionLoading} label="Refresh items" />}
          >
            {record.items?.length ? (
              <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-700">
                <table className="min-w-full text-sm">
                  <thead className="bg-slate-50 text-left text-[11px] font-bold uppercase tracking-[0.2em] text-slate-500 dark:bg-slate-900/60 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2.5">Product</th>
                      <th className="px-3 py-2.5">Qty</th>
                      <th className="px-3 py-2.5">Unit</th>
                      {canReadPrice && (
                  <>
                      <th className="px-3 py-2.5 text-right">Est. Price</th>
                      <th className="px-3 py-2.5 text-right">Est. Total</th>
                      </>
                      )}
                      <th className="px-3 py-2.5">Specifications</th>
                    </tr>
                  </thead>
                  <tbody>
                    {record.items.map((item, index) => (
                      <tr key={item.id || item.prItemId || item.productId || `rfq-detail-item-${index}`} className="border-t border-slate-100 dark:border-slate-700">
                        <td className="px-3 py-2.5 font-medium text-slate-800 dark:text-slate-100">{getItemProductName(item)}</td>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{item.quantity || 0}</td>
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{item.uom || "-"}</td>
                        {canReadPrice && (
                  <>
                        <td className="px-3 py-2.5 text-right text-slate-600 dark:text-slate-300">{formatCurrency(item.estimatedPrice || 0)}</td>
                        <td className="px-3 py-2.5 text-right font-semibold text-slate-800 dark:text-slate-100">{formatCurrency(Number(item.quantity || 0) * Number(item.estimatedPrice || 0))}</td>
                        </>
                        )}
                        <td className="px-3 py-2.5 text-slate-600 dark:text-slate-300">{item.specifications || "-"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-6 text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                No requested items are attached to this RFQ.
              </div>
            )}
          </SectionCard>

          <SectionCard
            eyebrow="Analytics"
            title="Vendor score outlook"
            description="Vendor-product scorecards beside the requested items to support evaluation and supplier comparison."
            action={<RefreshButton onClick={syncScorecardsSection} syncing={scorecardsSyncing} disabled={actionLoading} label="Refresh scorecards" />}
          >
            <div className="space-y-4">
              {scorecardsByProduct.map((entry) => (
                <div key={entry.productId} className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                  <div className="mb-3 flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{entry.productName}</div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">Latest vendor-product scorecards within the invited supplier pool.</div>
                    </div>
                    <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      {entry.vendorScorecards.length} scorecard{entry.vendorScorecards.length === 1 ? "" : "s"}
                    </span>
                  </div>

                  {entry.vendorScorecards.length ? (
                    <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
                      {entry.vendorScorecards.map((scorecard) => (
                        <div key={scorecard.id || `${entry.productId}-${scorecard.vendorId}`} className="rounded-2xl border border-slate-200 bg-white px-3 py-3 dark:border-slate-700 dark:bg-slate-800">
                          <div className="flex items-start justify-between gap-3">
                            <div>
                              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">{scorecard.vendorName}</div>
                              <div className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">{scorecard.scoreDate || "No score date"}</div>
                            </div>
                            <span className="rounded-full bg-emerald-50 px-2 py-1 text-xs font-bold text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200">
                              {scorecard.totalScore}
                            </span>
                          </div>

                          <div className="mt-3 flex flex-wrap gap-2">
                            {scorecard.factors.slice(0, 3).map((factor) => (
                              <span key={factor.code} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                                {factor.name}: {factor.score}
                              </span>
                            ))}
                            {!scorecard.factors.length && <span className="text-[11px] text-slate-500 dark:text-slate-400">No factor detail returned</span>}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-400">
                      No vendor-product scorecards are available for this RFQ item yet.
                    </div>
                  )}
                </div>
              ))}

              {!scorecardsByProduct.length && (
                <div className="rounded-2xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500 dark:border-slate-700 dark:text-slate-300">
                  No requested items are available for scorecard lookup.
                </div>
              )}
            </div>
          </SectionCard>

          {noteSections.length > 0 && (
            <SectionCard
              eyebrow="Notes"
              title="Commercial notes and instructions"
              description="Long-form RFQ context kept in compact cards instead of a stretched detail column."
              action={<RefreshButton onClick={syncRecordSections} syncing={recordSyncing} disabled={actionLoading} label="Refresh notes" />}
            >
              <div className="grid gap-3 xl:grid-cols-2">
                {noteSections.map((section) => (
                  <div key={section.key} className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-900/40">
                    <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">{section.title}</div>
                    {section.type === "list" ? (
                      <ul className="mt-3 space-y-2 text-sm text-slate-700 dark:text-slate-200">
                        {section.value.map((entry) => (
                          <li key={`${section.key}-${entry}`} className="rounded-xl bg-white px-3 py-2 dark:bg-slate-800">
                            {entry}
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-700 dark:text-slate-200">{section.value}</p>
                    )}
                  </div>
                ))}
              </div>
            </SectionCard>
          )}
        </div>

        <aside className="space-y-4">
          <SectionCard
            eyebrow="Sidebar"
            title="Commercial snapshot"
            description="Key RFQ facts kept visible while reviewing suppliers and item lines."
          >
            <div className="space-y-3">
              <SidebarRow label="Status" value={<ScmStatusBadge status={record.status} />} />
              <SidebarRow label="Source PR" value={record.sourcePR || "Manual RFQ"} muted={!record.sourcePR} />
              <SidebarRow label="Issue Date" value={formatDateLabel(record.date)} />
              <SidebarRow label="Deadline" value={formatDateLabel(record.deadline)} muted={!record.deadline} />
              <SidebarRow label="Company" value={record.company?.nameEn || record.company?.name || "-"} muted={!record.company?.nameEn && !record.company?.name} />
              <SidebarRow label="Sector" value={record.sector?.name || record.sectorName || "-"} muted={!record.sector?.name && !record.sectorName} />
              <SidebarRow label="Estimate" value={formatCurrency(record.estimatedTotal || 0)} />
              <SidebarRow label="Item Count" value={record.items?.length || 0} />
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Responses"
            title="Vendor response dashboard"
            description="A small side rail for response progress before jumping into comparison."
          >
            <div className="space-y-3">
              <SidebarRow label="Invited" value={invitedCount} />
              <SidebarRow label="Responded" value={responseCount} />
              <SidebarRow label="Pending" value={pendingResponseCount} muted={!pendingResponseCount} />
              <SidebarRow label="Response Rate" value={responseRate} />
              <SidebarRow label="Top Vendor" value={topScorecard ? topScorecard.vendorName : "No scorecards"} muted={!topScorecard} />
            </div>
          </SectionCard>

          <SectionCard
            eyebrow="Actions"
            title="Readiness notes"
            description="Compact reminders about the current RFQ stage and next operational moves."
          >
            <div className="space-y-3 text-sm text-slate-700 dark:text-slate-200">
              <div className="rounded-2xl bg-slate-50 px-3 py-3 dark:bg-slate-900/50">
                {record.status === "draft"
                  ? "This RFQ is still a draft. Send it when the vendor list, due date, and notes are final."
                  : ["sent", "quotations_received"].includes(record.status)
                    ? "The RFQ is live with suppliers. Capture incoming quotations or move to comparison when responses arrive."
                    : ["under_evaluation", "evaluated"].includes(record.status)
                      ? "Evaluation is underway. Use the score outlook and comparison actions to finalize vendor selection."
                      : "This RFQ is already terminal or converted beyond the active bidding stage."}
              </div>

              <div className="rounded-2xl border border-slate-200 px-3 py-3 dark:border-slate-700">
                <div className="text-[10px] font-bold uppercase tracking-[0.24em] text-slate-400 dark:text-slate-500">Action Access</div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${canUpdate ? "bg-sky-50 text-sky-700 dark:bg-sky-900/30 dark:text-sky-200" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300"}`}>
                    {canUpdate ? "Update enabled" : "Update hidden"}
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${canCreateQuotation ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-200" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300"}`}>
                    {canCreateQuotation ? "Quotation capture enabled" : "Quotation capture hidden"}
                  </span>
                  <span className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${canReadQuotation ? "bg-violet-50 text-violet-700 dark:bg-violet-900/30 dark:text-violet-200" : "bg-slate-100 text-slate-500 dark:bg-slate-700 dark:text-slate-300"}`}>
                    {canReadQuotation ? "Comparison enabled" : "Comparison hidden"}
                  </span>
                </div>
              </div>
            </div>
          </SectionCard>
        </aside>
      </div>
    </div>
  );
}