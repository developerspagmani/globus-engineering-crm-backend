/**
 * Determines whether an invoice record belongs to a specific inward entry.
 *
 * When `inv.inward_id` is present, matching is strictly scoped to that inward ID/number
 * so invoices from a closed inward never bleed into another inward that shares the
 * same customer and DC number. Legacy fallback matching by `inward_no` or
 * `dc_no + customer_id` only applies to migrated invoices with no `inward_id`, and
 * requires matching non-empty company/customer IDs on non-vendor inwards.
 */
export const doesInvoiceMatchInward = (inv: any, entry: any): boolean => {
  if (!inv || !entry) return false;

  const entryCompanyId = String(entry.company_id || '').toLowerCase().trim();
  const invCompanyId = String(inv.company_id || '').toLowerCase().trim();
  if (entryCompanyId && invCompanyId && entryCompanyId !== invCompanyId) {
    return false;
  }

  const entryId = String(entry.id || '').toLowerCase().trim();
  const entryNo = String(entry.inward_no || '').toLowerCase().trim();
  const invInwId = String(inv.inward_id || '').toLowerCase().trim();

  if (invInwId) {
    if (entryId && invInwId === entryId) {
      return true;
    }
    if (entryNo && (invInwId === entryNo || invInwId === `inw_${entryNo}`)) {
      return true;
    }
    return false;
  }

  // Vendor return inwards use empty customer_id and must not match customer invoices via fallback.
  if (String(entry.party_type || '').toLowerCase().trim() === 'vendor') {
    return false;
  }

  const entryCustomerId = String(entry.customer_id || '').trim();
  const invCustomerId = String(inv.customer_id || '').trim();
  if (!entryCustomerId || !invCustomerId || entryCustomerId !== invCustomerId) {
    return false;
  }

  const invInwNo = String(inv.inward_no || '').toLowerCase().trim();
  if (invInwNo && entryNo && invInwNo === entryNo) {
    return true;
  }

  const entryDc = String(entry.dc_no || '').trim().toLowerCase();
  const invDc = String(inv.dc_no || '').trim().toLowerCase();
  if (entryDc && invDc && entryDc === invDc) {
    return true;
  }

  return false;
};

/**
 * Builds Prisma `OR` filter conditions to fetch candidate invoices for a single inward entry.
 * Results should still be filtered with `doesInvoiceMatchInward(inv, entry)` after querying.
 */
export const buildInwardInvoiceOrConditions = (entry: any): any[] => {
  const entryId = String(entry?.id || '').trim();
  const entryNo = String(entry?.inward_no || '').trim();

  const searchIds = Array.from(
    new Set([
      ...(entryId ? [entryId] : []),
      ...(entryNo ? [entryNo, `inw_${entryNo}`] : [])
    ])
  );

  const orConditions: any[] = [];
  if (searchIds.length > 0) {
    orConditions.push({ inward_id: { in: searchIds } });
  }

  const isVendor = String(entry?.party_type || '').toLowerCase().trim() === 'vendor';
  const numCustId = entry?.customer_id ? parseInt(String(entry.customer_id), 10) : NaN;
  if (!isVendor && !isNaN(numCustId)) {
    const numInwNo = entryNo ? parseInt(entryNo, 10) : NaN;
    if (!isNaN(numInwNo)) {
      orConditions.push({
        inward_no: numInwNo,
        customer_id: numCustId,
        OR: [{ inward_id: null }, { inward_id: '' }]
      });
    }

    const dcNo = String(entry?.dc_no || '').trim();
    if (dcNo) {
      orConditions.push({
        dc_no: dcNo,
        customer_id: numCustId,
        OR: [{ inward_id: null }, { inward_id: '' }]
      });
    }
  }

  return orConditions;
};
