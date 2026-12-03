"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import SlidingSwitch from "@/components/shared/SlidingSwitch";

interface CryptoAssetRow {
  _id: string;
  coin: string;
  chain: string;
  type: string;
  status: boolean;
  payment_gateway_id?: { _id?: string; name?: string; alias?: string };
  credentials?: { credentials?: Array<{ address?: string }> };
}

interface CryptoTrxRow {
  _id: string;
  sender_address: string;
  receiver_address: string;
  amount: string;
  asset: string;
  chain: string;
  txn_hash: string;
  createdAt: string;
}

interface GwRow {
  _id: string;
  name: string;
  alias: string;
}

export default function AdminCryptoAssetsPage() {
  const [assets, setAssets] = useState<CryptoAssetRow[]>([]);
  const [transactions, setTransactions] = useState<CryptoTrxRow[]>([]);
  const [gateways, setGateways] = useState<GwRow[]>([]);
  const [gwId, setGwId] = useState("");
  const [coin, setCoin] = useState("");
  const [chain, setChain] = useState("");
  const [address, setAddress] = useState("");

  const load = () => {
    Promise.all([
      fetch("/api/admin/crypto-assets").then((r) => r.json()),
      fetch("/api/admin/payment-gateways?type=AUTOMATIC").then((r) => r.json()),
    ]).then(([ca, gw]) => {
      setAssets(ca?.data?.assets || []);
      setTransactions(ca?.data?.transactions || []);
      const gws: GwRow[] = gw?.data?.gateways || [];
      setGateways(gws);
      if (gws[0] && !gwId) setGwId(gws[0]._id);
    });
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addAsset = async (e: React.FormEvent) => {
    e.preventDefault();
    const res = await fetch("/api/admin/crypto-assets", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ op: "create", payment_gateway_id: gwId, coin, chain, address }),
    });
    const json = await res.json();
    if (!res.ok) return toast.error(json?.message?.error?.[0] || "Failed to save asset.");
    toast.success("Crypto wallet address stored!");
    setCoin("");
    setChain("");
    setAddress("");
    load();
  };

  return (
    <div className="table-area">
      <h5 className="title mb-3">Crypto Assets &amp; Incoming Transactions</h5>

      <form onSubmit={addAsset} className="row g-2 p-3 mb-4 bg-light border rounded">
        <div className="col-md-3">
          <select className="form--control" value={gwId} onChange={(e) => setGwId(e.target.value)} required>
            {gateways.map((g) => (
              <option key={g._id} value={g._id}>{g.name}</option>
            ))}
          </select>
        </div>
        <div className="col-md-2">
          <input className="form--control" required placeholder="Coin (e.g. USDT)" value={coin} onChange={(e) => setCoin(e.target.value)} />
        </div>
        <div className="col-md-2">
          <input className="form--control" required placeholder="Chain (e.g. TRC20)" value={chain} onChange={(e) => setChain(e.target.value)} />
        </div>
        <div className="col-md-3">
          <input className="form--control" required placeholder="Wallet Address..." value={address} onChange={(e) => setAddress(e.target.value)} />
        </div>
        <div className="col-md-2">
          <button type="submit" className="btn--base w-100">+ Add Wallet</button>
        </div>
      </form>

      <div className="table-responsive mb-4">
        <table className="custom-table">
          <thead>
            <tr>
              <th>Gateway</th>
              <th>Coin</th>
              <th>Chain</th>
              <th>Address</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {assets.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-4 text-muted">No crypto assets configured.</td></tr>
            ) : (
              assets.map((a) => (
                <tr key={a._id}>
                  <td>{a.payment_gateway_id?.name || "Crypto"}</td>
                  <td>{a.coin}</td>
                  <td>{a.chain}</td>
                  <td className="font-monospace small">{a.credentials?.credentials?.[0]?.address || "-"}</td>
                  <td>
                    <SlidingSwitch
                      checked={a.status}
                      activeLabel="Active"
                      inactiveLabel="Disabled"
                      onChange={async () => {
                        await fetch("/api/admin/crypto-assets", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ op: "status", id: a._id }),
                        });
                        load();
                      }}
                    />
                  </td>
                  <td>
                    <button
                      type="button"
                      className="btn btn-sm btn--danger"
                      onClick={async () => {
                        await fetch("/api/admin/crypto-assets", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ op: "delete", id: a._id }),
                        });
                        load();
                      }}
                    >
                      <i className="las la-trash" />
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <h6 className="mb-2">Recent Crypto Callback Transactions</h6>
      <div className="table-responsive">
        <table className="custom-table">
          <thead>
            <tr><th>Asset</th><th>Chain</th><th>Amount</th><th>Receiver</th><th>Txn Hash</th><th>Date</th></tr>
          </thead>
          <tbody>
            {transactions.length === 0 ? (
              <tr><td colSpan={6} className="text-center py-4 text-muted">No crypto transactions recorded yet.</td></tr>
            ) : (
              transactions.map((tx) => (
                <tr key={tx._id}>
                  <td>{tx.asset}</td>
                  <td>{tx.chain}</td>
                  <td>{tx.amount}</td>
                  <td className="font-monospace small">{tx.receiver_address}</td>
                  <td className="font-monospace small">{tx.txn_hash}</td>
                  <td>{new Date(tx.createdAt).toLocaleString()}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
