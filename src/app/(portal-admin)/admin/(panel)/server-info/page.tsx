"use client";

import { useEffect, useState } from "react";

export default function AdminServerInfoPage() {
  const [info, setInfo] = useState<Record<string, string>>({});

  useEffect(() => {
    fetch("/api/admin/server-info")
      .then((r) => r.json())
      .then((j) => j?.data && setInfo(j.data));
  }, []);

  return (
    <div className="table-area">
      <h5 className="title mb-3">Server Information</h5>
      <table className="custom-table">
        <tbody>
          {Object.entries(info).map(([k, v]) => (
            <tr key={k}>
              <th style={{ width: "35%" }} className="text-capitalize">{k}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
