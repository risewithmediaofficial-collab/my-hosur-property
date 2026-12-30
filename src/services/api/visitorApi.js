import apiClient from "./client";

export const submitVisitorLead = async (payload) => {
  const { data } = await apiClient.post("/api/visitor-leads", payload);
  return data;
};

export const fetchAdminVisitorLeads = async (token, params = {}) => {
  const { data } = await apiClient.get("/api/admin/visitor-leads", {
    headers: { Authorization: `Bearer ${token}` },
    params,
  });
  return data;
};

export const deleteAdminVisitorLead = async (token, id) => {
  const { data } = await apiClient.delete(`/api/admin/visitor-leads/${id}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return data;
};
