export async function call(path, init) {
  const res = await fetch(`/api/microdrama/${path}`, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(typeof data.error === 'string' ? data.error : 'Request failed'), { status: res.status });
  return data;
}
