import { useCallback, useEffect, useState } from "react";

import { apiRequest } from "../../api/client";

function useMealRequest(dateKey) {
  const [request, setRequest] = useState(null);
  const [loading, setLoading] = useState(Boolean(dateKey));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const load = useCallback(async (active = () => true) => {
    if (!dateKey) return;
    setLoading(true);
    setError("");
    try {
      const data = await apiRequest(`/api/member/meal-requests?date=${encodeURIComponent(dateKey)}`);
      if (active()) setRequest(data.request);
    } catch (err) {
      if (active()) {
        setRequest(null);
        setError(err?.data?.message || err.message || "Unable to load your meal request.");
      }
    } finally {
      if (active()) setLoading(false);
    }
  }, [dateKey]);

  useEffect(() => {
    let active = true;
    setRequest(null);
    setSuccess("");
    load(() => active);
    return () => { active = false; };
  }, [load]);

  const update = async (changes) => {
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const data = await apiRequest("/api/member/meal-requests", {
        method: "PUT",
        body: { date: dateKey, ...changes },
      });
      setRequest(data.request);
      return data.request;
    } catch (err) {
      setError(err?.data?.message || err.message || "Unable to save your meal request.");
      throw err;
    } finally {
      setSaving(false);
    }
  };

  return {
    request,
    loading,
    saving,
    error,
    success,
    setError,
    setSuccess,
    update,
  };
}

export default useMealRequest;
