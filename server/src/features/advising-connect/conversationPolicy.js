export function conversationSummary(c, actor) {
  const advisor = actor.actor === 'advisor';
  return { id: String(c._id), studentId: String(c.studentId), advisorId: String(c.advisorId), pinned: advisor ? c.advisorPinned : false, unreadCount: advisor ? c.advisorUnread : c.studentUnread, awaitingResponse: advisor && c.lastSender === 'student', updatedAt: c.updatedAt };
}
