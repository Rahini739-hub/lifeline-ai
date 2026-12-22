import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useCallback, useEffect, useState } from 'react';
import type { FormEvent } from 'react';
import type { Language } from '../i18n/translations';
import { TRANSLATIONS } from '../i18n/translations';
import { getDistrictLabel, TAMIL_NADU_DISTRICTS } from '../shared/districts';
import { AuroraButton } from './AuroraButton';

interface AdminDashboardViewProps {
  lang: Language;
  token: string;
}

type AdminTab = 'analytics' | 'users' | 'requests' | 'reports' | 'announcements' | 'audit';

export function AdminDashboardView({ lang, token }: AdminDashboardViewProps) {
  const t = TRANSLATIONS[lang];
  const [tab, setTab] = useState<AdminTab>('analytics');
  const [data, setData] = useState<{
    metrics: Record<string, number>;
    bloodGroupAnalytics: Array<{ bloodGroup: string; donors: number; available: number }>;
    districtAnalytics: Array<{ district: string; donors: number; available: number; verified: number }>;
    users: Array<Record<string, unknown>>;
    requests: Array<Record<string, unknown>>;
    reports: Array<Record<string, unknown>>;
    auditLogs: Array<Record<string, unknown>>;
    announcements: Array<Record<string, unknown>>;
  } | null>(null);
  const [error, setError] = useState('');

  // Announcement form
  const [titleEn, setTitleEn] = useState('');
  const [titleTa, setTitleTa] = useState('');
  const [bodyEn, setBodyEn] = useState('');
  const [bodyTa, setBodyTa] = useState('');
  const [annDistrict, setAnnDistrict] = useState('');
  const [annNotice, setAnnNotice] = useState('');

  const loadOverview = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/overview', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const b = await res.json().catch(() => ({}));
        throw new Error(b.error || t.common.error);
      }
      setData(await res.json());
    } catch (err) {
      setError(err instanceof Error ? err.message : t.common.error);
    }
  }, [t.common.error, token]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const handleVerify = async (userId: string, isVerified: boolean) => {
    const res = await fetch(`/api/admin/donors/${userId}/verify`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ isVerified }),
    });
    if (res.ok) loadOverview();
  };

  const handleUserStatus = async (userId: string, isActive: boolean) => {
    const res = await fetch(`/api/admin/users/${userId}/status`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive }),
    });
    if (res.ok) loadOverview();
  };

  const handleReportStatus = async (id: string, status: 'resolved' | 'dismissed') => {
    const res = await fetch(`/api/admin/reports/${id}`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ status }),
    });
    if (res.ok) loadOverview();
  };

  const handlePublishAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    setAnnNotice('');
    const res = await fetch('/api/admin/announcements', {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        titleEn,
        titleTa,
        bodyEn,
        bodyTa,
        district: annDistrict || null,
      }),
    });
    if (res.ok) {
      setTitleEn('');
      setTitleTa('');
      setBodyEn('');
      setBodyTa('');
      setAnnDistrict('');
      setAnnNotice(lang === 'ta' ? 'அறிவிப்பு வெளியிடப்பட்டது.' : 'Announcement published.');
      loadOverview();
    }
  };

  if (error) {
    return (
      <div className="mx-auto max-w-[1260px] px-4 py-12">
        <div className="glass-panel rounded-2xl p-6 text-sm text-[#8B1D3B] dark:text-[#FDA4AF]">
          {error}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto max-w-[1260px] px-4 py-12 text-sm text-[#3B1023]/70 dark:text-[#F8DDE3]/75">
        {t.common.loading}
      </div>
    );
  }

  const m = data.metrics;
  const kpis = [
    { label: t.admin.totalUsers, value: m.totalUsers },
    { label: t.admin.totalDonors, value: m.totalDonors },
    { label: t.admin.verifiedDonors, value: m.verifiedDonors },
    { label: t.admin.activeDonors, value: m.activeDonors },
    { label: t.admin.totalRequests, value: m.totalRequests },
    { label: t.admin.emergencyCount, value: m.emergencyRequests },
    { label: t.admin.completedCount, value: m.completedRequests },
    { label: t.admin.pendingCount, value: m.pendingRequests },
  ];

  return (
    <div className="mx-auto max-w-[1260px] px-4 sm:px-6 pt-4 pb-16 space-y-6">
      <div>
        <h1 className="font-script text-4xl sm:text-5xl font-bold text-[#6B1835] dark:text-[#F8DDE3]">
          {t.admin.title}
        </h1>
        <p className="text-sm text-[#3B1023]/75 dark:text-[#F8DDE3]/78 mt-1">{t.admin.subtitle}</p>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {kpis.map((k) => (
          <div key={k.label} className="glass-panel rounded-2xl p-4">
            <div className="text-xs text-[#3B1023]/70 dark:text-[#F8DDE3]/75">{k.label}</div>
            <div className="text-2xl sm:text-3xl font-bold font-mono-num text-[#6B1835] dark:text-[#F8DDE3] mt-1">
              {k.value ?? 0}
            </div>
          </div>
        ))}
      </div>

      {/* Segmented Tabs */}
      <div className="flex flex-wrap gap-1.5 p-1.5 glass-panel rounded-2xl w-fit">
        {(Object.keys(t.admin.tabs) as AdminTab[]).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === key
                ? 'bg-[#6B1835] text-[#FFF9F8]'
                : 'text-[#3B1023]/78 dark:text-[#F8DDE3]/82 hover:bg-[#6B1835]/10'
            }`}
          >
            {t.admin.tabs[key]}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'analytics' && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="glass-panel rounded-[2rem] p-6">
            <h2 className="text-lg font-semibold mb-4">Blood Group Availability</h2>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.bloodGroupAnalytics}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(107,24,53,0.12)" />
                  <XAxis dataKey="bloodGroup" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="donors" name="Total Donors" fill="#6B1835" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="available" name="Available" fill="#EAB9C6" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="glass-panel rounded-[2rem] p-6">
            <h2 className="text-lg font-semibold mb-4">Top Districts by Registered Donors</h2>
            <div className="h-[280px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.districtAnalytics.slice(0, 10)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(107,24,53,0.12)" />
                  <XAxis dataKey="district" tick={{ fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={60} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="donors" name="Registered" fill="#6B1835" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="verified" name="Verified" fill="#C97C94" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'users' && (
        <div className="glass-panel rounded-[2rem] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#6B1835]/14 dark:border-[#F8DDE3]/14 text-[#6B1835] dark:text-[#EAB9C6]">
              <tr>
                <th className="py-3.5 px-4">Name</th>
                <th className="py-3.5 px-4">Role</th>
                <th className="py-3.5 px-4">District</th>
                <th className="py-3.5 px-4">Blood Group</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#6B1835]/10 dark:divide-[#F8DDE3]/10">
              {data.users.map((u) => {
                const id = String(u.id);
                const role = String(u.role);
                const verified = Boolean(u.donor_verified);
                const active = Boolean(u.is_active);
                return (
                  <tr key={id} className="hover:bg-[#6B1835]/5">
                    <td className="py-3 px-4">
                      <div className="font-semibold">{String(u.full_name)}</div>
                      <div className="opacity-65">{String(u.email)}</div>
                    </td>
                    <td className="py-3 px-4 capitalize">{role}</td>
                    <td className="py-3 px-4">{getDistrictLabel(String(u.district), lang)}</td>
                    <td className="py-3 px-4 font-mono-num">{u.blood_group ? String(u.blood_group) : '—'}</td>
                    <td className="py-3 px-4">
                      {active ? 'Active' : 'Suspended'}
                      {role === 'donor' && (verified ? ' · Verified' : ' · Unverified')}
                    </td>
                    <td className="py-3 px-4 text-right space-x-2 whitespace-nowrap">
                      {role === 'donor' && (
                        <button
                          type="button"
                          onClick={() => handleVerify(id, !verified)}
                          className="text-[#6B1835] dark:text-[#EAB9C6] font-semibold hover:underline cursor-pointer"
                        >
                          {verified ? t.admin.unverify : t.admin.verify}
                        </button>
                      )}
                      {role !== 'admin' && (
                        <button
                          type="button"
                          onClick={() => handleUserStatus(id, !active)}
                          className="opacity-80 hover:underline cursor-pointer"
                        >
                          {active ? t.admin.suspend : t.admin.activate}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'requests' && (
        <div className="glass-panel rounded-[2rem] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#6B1835]/14 dark:border-[#F8DDE3]/14 text-[#6B1835] dark:text-[#EAB9C6]">
              <tr>
                <th className="py-3.5 px-4">Hospital</th>
                <th className="py-3.5 px-4">District</th>
                <th className="py-3.5 px-4">Group</th>
                <th className="py-3.5 px-4">Urgency</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#6B1835]/10 dark:divide-[#F8DDE3]/10">
              {data.requests.map((r) => (
                <tr key={String(r.id)} className="hover:bg-[#6B1835]/5">
                  <td className="py-3 px-4 font-medium">{String(r.hospital_name)}</td>
                  <td className="py-3 px-4">{getDistrictLabel(String(r.district), lang)}</td>
                  <td className="py-3 px-4 font-mono-num font-semibold">{String(r.blood_group)}</td>
                  <td className="py-3 px-4 capitalize">{String(r.urgency_level)}</td>
                  <td className="py-3 px-4 capitalize">{String(r.status)}</td>
                  <td className="py-3 px-4 font-mono-num">{String(r.required_date)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'reports' && (
        <div className="glass-panel rounded-[2rem] p-6 space-y-3">
          {data.reports.length === 0 ? (
            <p className="text-sm opacity-70">No open safety reports.</p>
          ) : (
            data.reports.map((rep) => (
              <div
                key={String(rep.id)}
                className="rounded-xl border border-[#6B1835]/14 dark:border-[#F8DDE3]/14 p-4 flex flex-wrap items-center justify-between gap-3 text-xs"
              >
                <div>
                  <div className="font-semibold">{String(rep.reason)}</div>
                  <div className="opacity-70 mt-0.5">
                    By {String(rep.reporter_name)} · Status: {String(rep.status)}
                  </div>
                </div>
                {rep.status === 'open' && (
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleReportStatus(String(rep.id), 'resolved')}
                      className="px-3 py-1.5 rounded-full bg-[#6B1835] text-[#FFF9F8] font-semibold cursor-pointer"
                    >
                      {t.admin.resolve}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReportStatus(String(rep.id), 'dismissed')}
                      className="px-3 py-1.5 rounded-full border border-[#6B1835]/20 cursor-pointer"
                    >
                      {t.admin.dismiss}
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'announcements' && (
        <form onSubmit={handlePublishAnnouncement} className="glass-panel rounded-[2rem] p-6 space-y-4 max-w-2xl">
          <h2 className="text-lg font-semibold">{t.admin.publishAnnouncement}</h2>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              required
              placeholder="English Title"
              value={titleEn}
              onChange={(e) => setTitleEn(e.target.value)}
              className="h-11 rounded-xl border border-[#6B1835]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm"
            />
            <input
              required
              placeholder="தமிழ் தலைப்பு"
              value={titleTa}
              onChange={(e) => setTitleTa(e.target.value)}
              className="h-11 rounded-xl border border-[#6B1835]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm"
            />
          </div>
          <textarea
            required
            rows={2}
            placeholder="English Message"
            value={bodyEn}
            onChange={(e) => setBodyEn(e.target.value)}
            className="w-full rounded-xl border border-[#6B1835]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 p-3 text-sm"
          />
          <textarea
            required
            rows={2}
            placeholder="தமிழ் செய்தி"
            value={bodyTa}
            onChange={(e) => setBodyTa(e.target.value)}
            className="w-full rounded-xl border border-[#6B1835]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 p-3 text-sm"
          />
          <select
            value={annDistrict}
            onChange={(e) => setAnnDistrict(e.target.value)}
            className="h-11 rounded-xl border border-[#6B1835]/20 bg-[#FFF9F8]/90 dark:bg-[#2B0B19]/90 px-3 text-sm"
          >
            <option value="">All 38 Districts</option>
            {TAMIL_NADU_DISTRICTS.map((d) => (
              <option key={d.name} value={d.name}>
                {getDistrictLabel(d.name, lang)}
              </option>
            ))}
          </select>
          {annNotice && <p className="text-xs font-medium text-[#1E6B45] dark:text-[#86EFAC]">{annNotice}</p>}
          <AuroraButton type="submit" variant="primary">
            <span>{t.admin.publishAnnouncement}</span>
          </AuroraButton>
        </form>
      )}

      {tab === 'audit' && (
        <div className="glass-panel rounded-[2rem] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#6B1835]/14 text-[#6B1835] dark:text-[#EAB9C6]">
              <tr>
                <th className="py-3 px-4">Timestamp</th>
                <th className="py-3 px-4">Action</th>
                <th className="py-3 px-4">Target</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#6B1835]/10">
              {data.auditLogs.map((log) => (
                <tr key={String(log.id)}>
                  <td className="py-2.5 px-4 font-mono-num">{String(log.created_at)}</td>
                  <td className="py-2.5 px-4 font-medium">{String(log.action)}</td>
                  <td className="py-2.5 px-4 opacity-75">
                    {String(log.target_type)} {log.target_id ? `· ${String(log.target_id).slice(0, 12)}` : ''}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
