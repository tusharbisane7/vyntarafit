
import React, { useCallback, useEffect, useState } from "react";
import { request } from "./api";

const money = paise =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format((Number(paise) || 0) / 100);

const today = () => new Date().toISOString().slice(0, 10);

// ==========================================
// AUTHENTICATION
// ==========================================

function Auth({ onDone }) {
  const [mode, setMode] = useState("register");

  const [form, setForm] = useState({
    gymName: "",
    ownerName: "",
    email: "",
    password: ""
  });

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const change = e =>
    setForm({ ...form, [e.target.name]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    setBusy(true);

    try {
      const data = await request(`/auth/${mode}`, {
        method: "POST",
        body: JSON.stringify(form)
      });

      localStorage.setItem("vyntarafit_token", data.token);
      onDone(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="auth-wrap">
      <section className="auth-card">
        <div className="brand-mark">V</div>

        <p className="eyebrow">GYM MANAGEMENT SAAS</p>
        <h1>Vyntarafit</h1>

        <p className="muted">
          Your gym operations, in one place.
        </p>

        <div className="tabs">
          <button
            className={mode === "register" ? "selected" : ""}
            onClick={() => setMode("register")}
            type="button"
          >
            Create gym
          </button>

          <button
            className={mode === "login" ? "selected" : ""}
            onClick={() => setMode("login")}
            type="button"
          >
            Sign in
          </button>
        </div>

        <form onSubmit={submit}>
          {mode === "register" && (
            <>
              <label>
                Gym name
                <input
                  name="gymName"
                  value={form.gymName}
                  onChange={change}
                  required
                  placeholder="Demo Fitness Club"
                />
              </label>

              <label>
                Owner name
                <input
                  name="ownerName"
                  value={form.ownerName}
                  onChange={change}
                  required
                  placeholder="Your name"
                />
              </label>
            </>
          )}

          <label>
            Email
            <input
              type="email"
              name="email"
              value={form.email}
              onChange={change}
              required
              placeholder="owner@example.com"
            />
          </label>

          <label>
            Password
            <input
              type="password"
              name="password"
              value={form.password}
              onChange={change}
              minLength="10"
              required
              placeholder="At least 10 characters"
            />
          </label>

          {error && <p className="error">{error}</p>}

          <button className="primary full" disabled={busy}>
            {busy
              ? "Please wait..."
              : mode === "register"
                ? "Create account"
                : "Sign in"}
          </button>
        </form>

        <p className="tiny">
          Keep your account credentials private.
        </p>
      </section>
    </main>
  );
}

// ==========================================
// DASHBOARD
// ==========================================

function Dashboard({ session, onLogout }) {
  const [plans, setPlans] = useState([]);
  const [members, setMembers] = useState([]);
  const [stats, setStats] = useState(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [planForm, setPlanForm] = useState({
    name: "",
    durationDays: 30,
    priceRupees: ""
  });

  // Member registration including WhatsApp consent
  const [memberForm, setMemberForm] = useState({
    name: "",
    phone: "",
    planId: "",
    startDate: today(),
    whatsappConsent: false
  });

  const [editingMember, setEditingMember] = useState(null);

  const [editForm, setEditForm] = useState({
    name: "",
    phone: "",
    email: "",
    notes: ""
  });

  const [renewingMember, setRenewingMember] = useState(null);

  const [renewForm, setRenewForm] = useState({
    planId: "",
    amountRupees: "",
    method: "cash"
  });

  const [paymentMember, setPaymentMember] = useState(null);

  const [paymentForm, setPaymentForm] = useState({
    amountRupees: "",
    method: "cash",
    note: ""
  });

  const [historyMember, setHistoryMember] = useState(null);
  const [paymentHistory, setPaymentHistory] = useState([]);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);

  // ==========================================
  // LOAD DASHBOARD
  // ==========================================

  const refresh = useCallback(async () => {
    try {
      setError("");

      const [planData, memberData, dashboardData] =
        await Promise.all([
          request("/plans"),
          request(
            `/phase2/members?q=${encodeURIComponent(search)}&status=${encodeURIComponent(statusFilter)}`
          ),
          request("/phase2/dashboard")
        ]);

      setPlans(planData.plans || []);
      setMembers(memberData.members || []);
      setStats(dashboardData);

    } catch (err) {
      setError(err.message);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    refresh();
  }, [refresh]);

  function showNotice(message) {
    setNotice(message);
    setError("");
  }

  // ==========================================
  // CREATE PLAN
  // ==========================================

  async function addPlan(e) {
    e.preventDefault();

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await request("/plans", {
        method: "POST",
        body: JSON.stringify(planForm)
      });

      setPlanForm({
        name: "",
        durationDays: 30,
        priceRupees: ""
      });

      showNotice("Membership plan created successfully.");

      await refresh();

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // REGISTER MEMBER + WHATSAPP CONSENT
  // ==========================================

  async function addMember(e) {
    e.preventDefault();

    setBusy(true);
    setError("");
    setNotice("");

    try {
      await request("/members", {
        method: "POST",
        body: JSON.stringify({
          name: memberForm.name,
          phone: memberForm.phone,
          planId: memberForm.planId,
          startDate: memberForm.startDate,
          whatsappConsent: memberForm.whatsappConsent === true
        })
      });

      setMemberForm({
        name: "",
        phone: "",
        planId: "",
        startDate: today(),
        whatsappConsent: false
      });

      showNotice("Member registered successfully.");

      await refresh();

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // EDIT MEMBER
  // ==========================================

  function startEdit(member) {
    setEditingMember(member);

    setEditForm({
      name: member.name || "",
      phone: member.phone || "",
      email: member.email || "",
      notes: member.notes || ""
    });
  }

  async function saveMember(e) {
    e.preventDefault();

    if (!editingMember) return;

    setBusy(true);

    try {
      await request(`/phase2/members/${editingMember._id}`, {
        method: "PATCH",
        body: JSON.stringify(editForm)
      });

      setEditingMember(null);

      showNotice("Member details updated.");

      await refresh();

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // ARCHIVE MEMBER
  // ==========================================

  async function archiveMember(member) {
    const confirmed = window.confirm(
      `Archive ${member.name}? Their payment history will be retained.`
    );

    if (!confirmed) return;

    setBusy(true);

    try {
      await request(`/phase2/members/${member._id}`, {
        method: "DELETE"
      });

      showNotice("Member archived successfully.");

      await refresh();

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // MEMBERSHIP RENEWAL
  // ==========================================

  function startRenewal(member) {
    const firstPlan = plans.find(p => p.active);

    setRenewingMember(member);

    setRenewForm({
      planId: member.planId?._id || firstPlan?._id || "",
      amountRupees: String(
        (member.planId?.pricePaise || firstPlan?.pricePaise || 0) / 100
      ),
      method: "cash"
    });
  }

  async function renewMembership(e) {
    e.preventDefault();

    if (!renewingMember) return;

    const amount = Number(renewForm.amountRupees);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid renewal payment amount.");
      return;
    }

    setBusy(true);

    try {
      await request(
        `/phase2/members/${renewingMember._id}/renew`,
        {
          method: "POST",
          body: JSON.stringify({
            planId: renewForm.planId,
            payment: {
              amountPaise: Math.round(amount * 100),
              method: renewForm.method,
              note: "Membership renewal"
            }
          })
        }
      );

      setRenewingMember(null);

      showNotice("Membership renewed and payment recorded.");

      await refresh();

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // RECORD PAYMENT
  // ==========================================

  function startPayment(member) {
    setPaymentMember(member);

    setPaymentForm({
      amountRupees: String(
        (member.planId?.pricePaise || 0) / 100
      ),
      method: "cash",
      note: ""
    });
  }

  async function recordPayment(e) {
    e.preventDefault();

    if (!paymentMember) return;

    const amount = Number(paymentForm.amountRupees);

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid payment amount.");
      return;
    }

    setBusy(true);

    try {
      await request(
        `/phase2/members/${paymentMember._id}/payments`,
        {
          method: "POST",
          body: JSON.stringify({
            amountPaise: Math.round(amount * 100),
            method: paymentForm.method,
            note: paymentForm.note
          })
        }
      );

      setPaymentMember(null);

      showNotice("Payment recorded successfully.");

      await refresh();

    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // ==========================================
  // PAYMENT HISTORY
  // ==========================================

  async function openPaymentHistory(member) {
    setHistoryMember(member);
    setPaymentHistory([]);
    setError("");

    try {
      const data = await request(
        `/phase2/members/${member._id}/payments`
      );

      setPaymentHistory(data.payments || []);

    } catch (err) {
      setError(err.message);
    }
  }

  const activePlans = plans.filter(p => p.active);

  // ==========================================
  // DASHBOARD UI
  // ==========================================

  return (
    <div className="app-shell">

      <header className="topbar">
        <div className="brand">
          <span className="brand-mark small">V</span>
          <b>Vyntarafit</b>
        </div>

        <div className="top-actions">
          <span className="gym-name">
            {session.gym?.name}
          </span>

          <button className="ghost" onClick={onLogout}>
            Sign out
          </button>
        </div>
      </header>

      <main className="content">

        <div className="welcome">
          <div>
            <p className="eyebrow">PHASE 3 · WHATSAPP INTEGRATION</p>

            <h1>Gym dashboard</h1>

            <p className="muted">
              Manage members, memberships and payments.
            </p>
          </div>

          <button className="ghost" onClick={refresh}>
            Refresh dashboard
          </button>
        </div>

        {error && <div className="alert">{error}</div>}
        {notice && <div className="success">{notice}</div>}

        {/* DASHBOARD STATS */}

        <section className="stats">

          <article className="stat">
            <span>Total members</span>
            <strong>{stats?.totalMembers ?? members.length}</strong>
          </article>

          <article className="stat">
            <span>Active memberships</span>
            <strong>{stats?.activeMembers ?? 0}</strong>
          </article>

          <article className="stat">
            <span>Expired memberships</span>
            <strong>{stats?.expiredMembers ?? 0}</strong>
          </article>

          <article className="stat">
            <span>Expiring in 3 days</span>
            <strong>{stats?.expiringSoon ?? 0}</strong>
          </article>

          <article className="stat">
            <span>Paused memberships</span>
            <strong>{stats?.pausedMembers ?? 0}</strong>
          </article>

          <article className="stat">
            <span>Total recorded revenue</span>
            <strong>{money(stats?.revenuePaise)}</strong>
          </article>

        </section>

        {/* PLANS AND MEMBER REGISTRATION */}

        <section className="two-col">

          {/* CREATE PLAN */}

          <article className="panel">

            <div className="panel-head">
              <div>
                <p className="eyebrow">CATALOGUE</p>
                <h2>Create a plan</h2>
              </div>
            </div>

            <form onSubmit={addPlan} className="stack">

              <label>
                Plan name

                <input
                  value={planForm.name}
                  onChange={e =>
                    setPlanForm({
                      ...planForm,
                      name: e.target.value
                    })
                  }
                  required
                  placeholder="Monthly membership"
                />
              </label>

              <div className="form-row">

                <label>
                  Duration (days)

                  <input
                    type="number"
                    min="1"
                    max="3660"
                    value={planForm.durationDays}
                    onChange={e =>
                      setPlanForm({
                        ...planForm,
                        durationDays: e.target.value
                      })
                    }
                    required
                  />
                </label>

                <label>
                  Price (₹)

                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={planForm.priceRupees}
                    onChange={e =>
                      setPlanForm({
                        ...planForm,
                        priceRupees: e.target.value
                      })
                    }
                    required
                  />
                </label>

              </div>

              <button className="primary" disabled={busy}>
                Save plan
              </button>

            </form>

            <div className="mini-list">

              {plans.map(plan => (
                <div className="mini-item" key={plan._id}>
                  <span>
                    <b>{plan.name}</b>
                    <small>{plan.durationDays} days</small>
                  </span>

                  <b>{money(plan.pricePaise)}</b>
                </div>
              ))}

              {!plans.length && (
                <p className="muted">No plans created yet.</p>
              )}

            </div>

          </article>

          {/* ADD MEMBER */}

          <article className="panel">

            <div className="panel-head">
              <div>
                <p className="eyebrow">REGISTRATION</p>
                <h2>Add a member</h2>
              </div>
            </div>

            <form onSubmit={addMember} className="stack">

              <label>
                Member name

                <input
                  value={memberForm.name}
                  onChange={e =>
                    setMemberForm({
                      ...memberForm,
                      name: e.target.value
                    })
                  }
                  required
                  placeholder="Member full name"
                />
              </label>

              <label>
                WhatsApp phone

                <input
                  type="tel"
                  value={memberForm.phone}
                  onChange={e =>
                    setMemberForm({
                      ...memberForm,
                      phone: e.target.value
                    })
                  }
                  required
                  placeholder="Country code + number"
                />
              </label>

              <label>
                Membership plan

                <select
                  value={memberForm.planId}
                  onChange={e =>
                    setMemberForm({
                      ...memberForm,
                      planId: e.target.value
                    })
                  }
                  required
                >
                  <option value="">Choose a plan</option>

                  {activePlans.map(plan => (
                    <option key={plan._id} value={plan._id}>
                      {plan.name} · {money(plan.pricePaise)}
                    </option>
                  ))}

                </select>
              </label>

              <label>
                Start date

                <input
                  type="date"
                  value={memberForm.startDate}
                  onChange={e =>
                    setMemberForm({
                      ...memberForm,
                      startDate: e.target.value
                    })
                  }
                  required
                />
              </label>

              {/* WHATSAPP CONSENT */}

              <label className="consent-option">
                <input
                  type="checkbox"
                  checked={memberForm.whatsappConsent}
                  onChange={e =>
                    setMemberForm({
                      ...memberForm,
                      whatsappConsent: e.target.checked
                    })
                  }
                />

                <span>
                  Member agrees to receive WhatsApp messages.
                  <small>
                    Only send messages after the member has explicitly opted in.
                  </small>
                </span>
              </label>

              <button
                className="primary"
                disabled={busy || !activePlans.length}
              >
                {busy ? "Please wait..." : "Add member"}
              </button>

            </form>

          </article>

        </section>

        {/* MEMBER DIRECTORY */}

        <section className="panel members-panel">

          <div className="panel-head">
            <div>
              <p className="eyebrow">MEMBER DIRECTORY</p>
              <h2>Manage members</h2>
            </div>
          </div>

          <div className="p2-filters">

            <input
              placeholder="Search name, phone or member ID"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />

            <select
              value={statusFilter}
              onChange={e => setStatusFilter(e.target.value)}
            >
              <option value="">All memberships</option>
              <option value="active">Active</option>
              <option value="expired">Expired</option>
              <option value="paused">Paused</option>
            </select>

            <button className="primary" onClick={refresh}>
              Search
            </button>

          </div>

          <div className="table-wrap">

            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Phone</th>
                  <th>Plan</th>
                  <th>Expiry</th>
                  <th>Membership</th>
                  <th>Payment</th>
                  <th>Actions</th>
                </tr>
              </thead>

              <tbody>

                {members.map(member => (
                  <tr key={member._id}>

                    <td>
                      <b>{member.name}</b>
                      <small>{member.memberCode}</small>
                    </td>

                    <td>{member.phone}</td>

                    <td>{member.planId?.name || "—"}</td>

                    <td>
                      {member.expiryDate
                        ? new Date(member.expiryDate).toLocaleDateString("en-IN")
                        : "—"}
                    </td>

                    <td>
                      <span className={`status ${member.membershipStatus}`}>
                        {member.membershipStatus}
                      </span>
                    </td>

                    <td>
                      <span className={`status ${member.paymentStatus}`}>
                        {member.paymentStatus}
                      </span>
                    </td>

                    <td>
                      <div className="action-buttons">

                        <button
                          className="ghost"
                          onClick={() => startEdit(member)}
                        >
                          Edit
                        </button>

                        <button
                          className="ghost"
                          onClick={() => startRenewal(member)}
                          disabled={member.membershipStatus === "paused"}
                        >
                          Renew
                        </button>

                        <button
                          className="ghost"
                          onClick={() => startPayment(member)}
                        >
                          Payment
                        </button>

                        <button
                          className="ghost"
                          onClick={() => openPaymentHistory(member)}
                        >
                          History
                        </button>

                        <button
                          className="danger-button"
                          onClick={() => archiveMember(member)}
                        >
                          Archive
                        </button>

                      </div>
                    </td>

                  </tr>
                ))}

              </tbody>
            </table>

            {!members.length && (
              <p className="empty">No members found.</p>
            )}

          </div>

        </section>

        {/* EDIT MEMBER MODAL */}

        {editingMember && (
          <Modal
            title={`Edit ${editingMember.name}`}
            onClose={() => setEditingMember(null)}
          >
            <form onSubmit={saveMember} className="stack">

              <label>
                Name
                <input
                  value={editForm.name}
                  onChange={e =>
                    setEditForm({
                      ...editForm,
                      name: e.target.value
                    })
                  }
                  required
                />
              </label>

              <label>
                Phone
                <input
                  value={editForm.phone}
                  onChange={e =>
                    setEditForm({
                      ...editForm,
                      phone: e.target.value
                    })
                  }
                  required
                />
              </label>

              <label>
                Email
                <input
                  type="email"
                  value={editForm.email}
                  onChange={e =>
                    setEditForm({
                      ...editForm,
                      email: e.target.value
                    })
                  }
                />
              </label>

              <label>
                Notes
                <textarea
                  value={editForm.notes}
                  onChange={e =>
                    setEditForm({
                      ...editForm,
                      notes: e.target.value
                    })
                  }
                />
              </label>

              <button className="primary" disabled={busy}>
                Save changes
              </button>

            </form>
          </Modal>
        )}

        {/* RENEW MEMBERSHIP MODAL */}

        {renewingMember && (
          <Modal
            title={`Renew ${renewingMember.name}`}
            onClose={() => setRenewingMember(null)}
          >
            <form onSubmit={renewMembership} className="stack">

              <label>
                Select plan

                <select
                  value={renewForm.planId}
                  onChange={e => {
                    const plan = plans.find(
                      p => p._id === e.target.value
                    );

                    setRenewForm({
                      ...renewForm,
                      planId: e.target.value,
                      amountRupees: String(
                        (plan?.pricePaise || 0) / 100
                      )
                    });
                  }}
                  required
                >
                  <option value="">Choose plan</option>

                  {activePlans.map(plan => (
                    <option key={plan._id} value={plan._id}>
                      {plan.name} ({plan.durationDays} days)
                    </option>
                  ))}

                </select>
              </label>

              <label>
                Payment amount (₹)

                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={renewForm.amountRupees}
                  onChange={e =>
                    setRenewForm({
                      ...renewForm,
                      amountRupees: e.target.value
                    })
                  }
                  required
                />
              </label>

              <label>
                Payment method

                <select
                  value={renewForm.method}
                  onChange={e =>
                    setRenewForm({
                      ...renewForm,
                      method: e.target.value
                    })
                  }
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="other">Other</option>
                </select>
              </label>

              <p className="muted">
                The renewal period is calculated using the selected plan's duration.
              </p>

              <button className="primary" disabled={busy}>
                Confirm renewal
              </button>

            </form>
          </Modal>
        )}

        {/* RECORD PAYMENT MODAL */}

        {paymentMember && (
          <Modal
            title={`Record payment · ${paymentMember.name}`}
            onClose={() => setPaymentMember(null)}
          >
            <form onSubmit={recordPayment} className="stack">

              <label>
                Amount (₹)

                <input
                  type="number"
                  min="0.01"
                  step="0.01"
                  value={paymentForm.amountRupees}
                  onChange={e =>
                    setPaymentForm({
                      ...paymentForm,
                      amountRupees: e.target.value
                    })
                  }
                  required
                />
              </label>

              <label>
                Payment method

                <select
                  value={paymentForm.method}
                  onChange={e =>
                    setPaymentForm({
                      ...paymentForm,
                      method: e.target.value
                    })
                  }
                >
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="other">Other</option>
                </select>
              </label>

              <label>
                Note

                <input
                  value={paymentForm.note}
                  onChange={e =>
                    setPaymentForm({
                      ...paymentForm,
                      note: e.target.value
                    })
                  }
                  placeholder="Optional payment note"
                />
              </label>

              <button className="primary" disabled={busy}>
                Save payment
              </button>

            </form>
          </Modal>
        )}

        {/* PAYMENT HISTORY MODAL */}

        {historyMember && (
          <Modal
            title={`Payment history · ${historyMember.name}`}
            onClose={() => setHistoryMember(null)}
          >
            {paymentHistory.length ? (

              <div className="table-wrap">

                <table>
                  <thead>
                    <tr>
                      <th>Date</th>
                      <th>Amount</th>
                      <th>Method</th>
                      <th>Note</th>
                    </tr>
                  </thead>

                  <tbody>
                    {paymentHistory.map(payment => (
                      <tr key={payment._id}>
                        <td>
                          {new Date(payment.createdAt).toLocaleDateString("en-IN")}
                        </td>

                        <td>{money(payment.amountPaise)}</td>

                        <td>{payment.method}</td>

                        <td>{payment.note || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>

              </div>

            ) : (
              <p className="muted">No payment records found.</p>
            )}

          </Modal>
        )}

        <p className="footer-note">
          Vyntarafit · Member management, renewals, payments and WhatsApp integration.
        </p>

      </main>
    </div>
  );
}

// ==========================================
// REUSABLE MODAL
// ==========================================

function Modal({ title, onClose, children }) {
  return (
    <div
      className="modal-overlay"
      onMouseDown={e => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <section className="modal-card">

        <div className="modal-header">
          <h2>{title}</h2>

          <button
            className="ghost"
            onClick={onClose}
            type="button"
          >
            Close
          </button>
        </div>

        {children}

      </section>
    </div>
  );
}

// ==========================================
// MAIN APP
// ==========================================

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    async function checkSession() {
      if (localStorage.getItem("vyntarafit_token")) {
        try {
          const data = await request("/auth/me");
          setSession(data);
        } catch {
          localStorage.removeItem("vyntarafit_token");
        }
      }

      setChecking(false);
    }

    checkSession();
  }, []);

  function logout() {
    localStorage.removeItem("vyntarafit_token");
    setSession(null);
  }

  if (checking) {
    return (
      <div className="loading">
        Loading Vyntarafit...
      </div>
    );
  }

  return session
    ? <Dashboard session={session} onLogout={logout} />
    : <Auth onDone={setSession} />;
}
