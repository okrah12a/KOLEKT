const dateOnly = (date) => (date ? date.toISOString().slice(0, 10) : null);

// Equal split: everyone pays the same share, rounded up to the next kobo.
function perMemberAmount(group) {
  if (group.splitMode !== 'equal' || !group.plannedMembers) return null;
  return Math.ceil(group.targetAmount / group.plannedMembers);
}

// Full group, for people who are in it (or asking about their own groups)
function serializeGroup(group, { role, membershipStatus, memberCount }) {
  return {
    id: group.id,
    code: group.code,
    name: group.name,
    description: group.description,
    category: group.category,
    currency: group.currency,
    targetAmount: group.targetAmount,
    collectedAmount: group.collectedAmount,
    splitMode: group.splitMode,
    perMemberAmount: perMemberAmount(group),
    memberCount,
    plannedMembers: group.plannedMembers || null,
    frequency: group.frequency,
    startDate: dateOnly(group.startDate),
    deadline: dateOnly(group.deadline),
    isPublic: group.isPublic,
    chatEnabled: group.chatEnabled,
    remindersEnabled: group.remindersEnabled,
    imageUrl: group.imageUrl,
    role,
    membershipStatus,
    createdAt: group.createdAt,
  };
}

// What someone sees after entering a code, before the owner approves them
function serializeGroupPreview(group, { memberCount }) {
  return {
    id: group.id,
    name: group.name,
    description: group.description,
    category: group.category,
    currency: group.currency,
    imageUrl: group.imageUrl,
    memberCount,
    deadline: dateOnly(group.deadline),
  };
}

function serializeMembership(membership) {
  return {
    id: membership.id,
    groupId: String(membership.groupId),
    userId: String(membership.userId),
    role: membership.role,
    status: membership.status,
    amountDue: membership.amountDue,
    amountPaid: membership.amountPaid,
    joinedAt: membership.joinedAt,
    createdAt: membership.createdAt,
  };
}

function serializeTransaction(tx) {
  return {
    id: tx.id,
    reference: tx.reference,
    groupId: String(tx.groupId),
    groupName: tx.groupName,
    amount: tx.amount,
    currency: tx.currency,
    method: tx.method,
    status: tx.status,
    paidAt: tx.paidAt || null,
    createdAt: tx.createdAt,
  };
}

module.exports = {
  perMemberAmount,
  serializeTransaction,
  serializeGroup,
  serializeGroupPreview,
  serializeMembership,
};
