"use client";

import React, { useState, useEffect } from 'react';
import { useAuth } from '@/context/AuthContext';
import { canJeTestWorkOnTicket, canFinalCloseTicket } from '@/lib/rbac';
import { formatTicketIdForDisplay } from '@/lib/ticketing';

export interface TicketToResolve {
  rowIndex: number;
  ticketId: string;
  module: 'BREAKER' | 'TRANSFORMER';
  substation: string;
  equipmentName: string;
  voltageLevel?: string;
  defect: string;
  reportedBy?: string;
  reportedByAuthority?: string;
  date?: string;
  time?: string;
  ticketStatus?: string;
  materialRequired?: string;
  actionTaken?: string;
  actionTakenBy?: string;
  jeRemark?: string;
  supervisionRemark?: string;
  remarkGivenBy?: string;
  closedBy?: string;
}

interface DefectTicketResolveModalProps {
  isOpen: boolean;
  ticket: TicketToResolve | null;
  onClose: () => void;
  onResolved: () => void;
}

export default function DefectTicketResolveModal({
  isOpen,
  ticket,
  onClose,
  onResolved,
}: DefectTicketResolveModalProps) {
  const { user } = useAuth();
  const [materialRequired, setMaterialRequired] = useState('');
  const [actionTaken, setActionTaken] = useState('');
  const [jeRemark, setJeRemark] = useState('');
  const [supervisionRemark, setSupervisionRemark] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittingAction, setSubmittingAction] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState('');

  // Sync inputs with selected ticket data
  useEffect(() => {
    if (ticket) {
      setMaterialRequired(ticket.materialRequired || '');
      setActionTaken(ticket.actionTaken || '');
      setJeRemark(ticket.jeRemark || '');
      setSupervisionRemark(ticket.supervisionRemark || '');
      setErrorMsg('');
    }
  }, [ticket]);

  if (!isOpen || !ticket) return null;

  const isJeAuthorized = canJeTestWorkOnTicket(user?.role, user?.authority);
  const canClose = canFinalCloseTicket(user?.role, user?.authority);

  const endpoint =
    ticket.module === 'BREAKER'
      ? '/api/maintenance/breaker'
      : '/api/maintenance/transformer';

  // Helper for sending API updates
  const executeTicketAction = async (actionType: 'save_material' | 'complete_work' | 'final_close') => {
    setErrorMsg('');

    if (actionType === 'save_material') {
      if (!materialRequired.trim()) {
        setErrorMsg('Please enter Material Required before saving.');
        return;
      }
    }

    if (actionType === 'complete_work') {
      if (!actionTaken.trim()) {
        setErrorMsg('Please describe the Action Taken / Rectification Details before putting ticket on hold.');
        return;
      }
    }

    setIsSubmitting(true);
    setSubmittingAction(actionType);

    try {
      const res = await fetch(endpoint, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: actionType,
          rowIndex: ticket.rowIndex,
          materialRequired: materialRequired.trim(),
          actionTaken: actionTaken.trim(),
          jeRemark: jeRemark.trim(),
          supervisoryRemarks: supervisionRemark.trim(),
          userName: user?.fullName || user?.username,
          userRole: user?.role,
          userAuthority: user?.authority,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update ticket.');
      }

      onResolved();
      onClose();
    } catch (err: any) {
      console.error('Error executing ticket action:', err);
      setErrorMsg(err.message || 'Operation failed. Please try again.');
    } finally {
      setIsSubmitting(false);
      setSubmittingAction('');
    }
  };

  // Status badge styling helper
  const renderStatusBadge = (status?: string) => {
    const s = (status || 'OPEN').toUpperCase();
    if (s.includes('CLOSED')) {
      return (
        <span className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold bg-emerald-500/20 text-emerald-400 border border-emerald-500/40">
          CLOSED
        </span>
      );
    }
    if (s.includes('ON HOLD')) {
      return (
        <span className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold bg-purple-500/20 text-purple-300 border border-purple-500/40">
          TICKET ON HOLD
        </span>
      );
    }
    if (s.includes('AWAITING') || s.includes('MATERIAL')) {
      return (
        <span className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold bg-sky-500/20 text-sky-300 border border-sky-500/40">
          AWAITING MATERIAL
        </span>
      );
    }
    return (
      <span className="px-2.5 py-0.5 rounded-full font-mono text-[11px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/40">
        OPEN (Defect Reported)
      </span>
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fadeIn">
      <div className="bg-slate-900 border border-slate-700 w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="p-5 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="p-2.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30 text-xl">
              🛠️
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-lg font-bold text-slate-100">
                  Maintenance Defect Ticket
                </h3>
                <span className="px-2.5 py-0.5 rounded-full font-mono text-xs font-bold bg-slate-800 text-slate-200 border border-slate-700">
                  {formatTicketIdForDisplay(ticket.ticketId, ticket.date, ticket.substation, ticket.rowIndex)}
                </span>
                {renderStatusBadge(ticket.ticketStatus)}
              </div>
              <p className="text-xs text-slate-400 mt-0.5">
                {ticket.substation}{ticket.equipmentName ? ` • ${ticket.equipmentName}` : ''}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-100 hover:bg-slate-800 rounded-lg transition-colors"
          >
            ✕
          </button>
        </div>

        {/* Content Body */}
        <div className="p-6 space-y-4 overflow-y-auto">
          {errorMsg && (
            <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-red-400 text-xs font-medium">
              ⚠️ {errorMsg}
            </div>
          )}

          {/* Ticket Information Card */}
          <div className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 space-y-2.5">
            <div className="flex items-center justify-between text-xs text-slate-400">
              <span>
                📍 <strong>{ticket.substation}</strong> {ticket.equipmentName ? `• ${ticket.equipmentName}` : ''} {ticket.voltageLevel ? `(${ticket.voltageLevel})` : ''}
              </span>
              <span>{ticket.date} {ticket.time || ''}</span>
            </div>

            <div className="text-xs text-slate-300">
              <span className="text-amber-400 font-semibold uppercase text-[10px] block tracking-wider">
                Defect / Shortcoming Identified:
              </span>
              <p className="mt-1 p-2.5 bg-slate-900 rounded-xl border border-slate-800 font-sans leading-relaxed text-slate-200">
                {ticket.defect}
              </p>
            </div>

            {(ticket.reportedBy || ticket.reportedByAuthority) && (
              <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-2">
                <span>
                  Reported By: <span className="text-slate-200 font-semibold">{ticket.reportedBy || 'Officer'}</span>
                </span>
                {ticket.reportedByAuthority && (
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-bold font-mono border ${
                      ticket.reportedByAuthority === 'TEST'
                        ? 'bg-cyan-500/20 text-cyan-300 border-cyan-500/40'
                        : ticket.reportedByAuthority === 'ADMIN'
                        ? 'bg-purple-500/20 text-purple-300 border-purple-500/40'
                        : 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                    }`}
                  >
                    {ticket.reportedByAuthority}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* JE (Test) Action Form Fields */}
          <div className="space-y-3.5 pt-1">
            <div className="border-t border-slate-800 pt-3">
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-1">
                Material Req For Maintenance / Spare Parts Replaced
              </label>
              <input
                type="text"
                value={materialRequired}
                onChange={(e) => setMaterialRequired(e.target.value)}
                disabled={!isJeAuthorized}
                placeholder="e.g. 1 set auxiliary contacts, CTC cleaning solvent, 5kg SF6 gas"
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-60 transition-colors"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-1">
                Action Taken / Rectification Details
              </label>
              <textarea
                rows={3}
                value={actionTaken}
                onChange={(e) => setActionTaken(e.target.value)}
                disabled={!isJeAuthorized}
                placeholder="Describe rectifications performed, contact overhauls, test values, and final status (e.g. Breaker overhauled, contacts adjusted, tested normal on full load)."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl p-3 text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-60 transition-colors"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-300 uppercase tracking-wider block mb-1">
                JE (Test) Remark
              </label>
              <input
                type="text"
                value={jeRemark}
                onChange={(e) => setJeRemark(e.target.value)}
                disabled={!isJeAuthorized}
                placeholder="e.g. Tested contacts; mechanism healthy. Kept on trial load observation."
                className="w-full bg-slate-950 border border-slate-700 rounded-xl px-3.5 py-2.5 text-xs sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-blue-500 disabled:opacity-60 transition-colors"
              />
            </div>

            {/* AE / EE (Test) Supervision Remark Field */}
            {canClose && (
              <div className="p-3.5 rounded-2xl bg-purple-500/10 border border-purple-500/30 space-y-2 mt-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-purple-300 uppercase tracking-wider block">
                    Supervision / Final Remark (Optional)
                  </label>
                  <span className="text-[10px] text-purple-400 font-mono">
                    AE (Meter / Test) &amp; EE Approval
                  </span>
                </div>
                <textarea
                  rows={2}
                  value={supervisionRemark}
                  onChange={(e) => setSupervisionRemark(e.target.value)}
                  placeholder="Optional supervision or verification remarks prior to permanent ticket closure (e.g. Inspected and verified normal operation under supervision)."
                  className="w-full bg-slate-950 border border-purple-500/30 rounded-xl p-2.5 text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-purple-400 transition-colors"
                />
              </div>
            )}

            {/* Active Operator Status Bar */}
            <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 text-xs text-slate-400 flex items-center justify-between">
              <span>Acting Officer:</span>
              <span className="font-semibold text-slate-200">
                {user?.fullName || user?.username} ({user?.shortTitle || user?.role}) — {user?.authority} Authority
              </span>
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="p-4 sm:p-5 border-t border-slate-800 bg-slate-950 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-4 py-2 rounded-xl text-xs font-medium text-slate-400 hover:text-slate-200 hover:bg-slate-800 transition-colors"
          >
            Cancel
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* 1. JE Test Button: Save Material Requirement -> AWAITING MATERIAL */}
            {isJeAuthorized && (
              <button
                type="button"
                onClick={() => executeTicketAction('save_material')}
                disabled={isSubmitting || !materialRequired.trim()}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white transition-all shadow flex items-center gap-1.5"
                title="Save required materials and place ticket in AWAITING MATERIAL status"
              >
                {isSubmitting && submittingAction === 'save_material' ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <span>📦</span>
                    <span>Save Material Requirement</span>
                  </>
                )}
              </button>
            )}

            {/* 2. JE Test Button: Complete Work -> TICKET ON HOLD */}
            {/* JE (Test) CANNOT close the ticket permanently! */}
            {isJeAuthorized && (
              <button
                type="button"
                onClick={() => executeTicketAction('complete_work')}
                disabled={isSubmitting || !actionTaken.trim()}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-white transition-all shadow flex items-center gap-1.5"
                title="Mark rectification done and place ticket on hold pending AE/EE final closure"
              >
                {isSubmitting && submittingAction === 'complete_work' ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    <span>Submitting...</span>
                  </>
                ) : (
                  <>
                    <span>⏳</span>
                    <span>Complete Work (Put Ticket On Hold)</span>
                  </>
                )}
              </button>
            )}

            {/* 3. AE (Test / Meter) & EE (Test) Button: Final Close Ticket -> CLOSED */}
            {/* Remark is optional! JE (Test) CANNOT see or click this button! */}
            {canClose && (
              <button
                type="button"
                onClick={() => executeTicketAction('final_close')}
                disabled={isSubmitting}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white transition-all shadow flex items-center gap-1.5"
                title="Permanently close this maintenance defect ticket (Supervision remark is optional)"
              >
                {isSubmitting && submittingAction === 'final_close' ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                    <span>Closing Ticket...</span>
                  </>
                ) : (
                  <>
                    <span>✓</span>
                    <span>Final Close Ticket</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
