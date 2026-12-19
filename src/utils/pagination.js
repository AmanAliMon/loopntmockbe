exports.parsePagination = (query) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  return { page, limit, offset: (page - 1) * limit };
};

exports.paginated = (data, { page, limit }, total) => ({
  success: true,
  message: 'Operation completed successfully',
  data,
  pagination: {
    page,
    limit,
    total,
    total_pages: Math.ceil(total / limit) || 1,
  },
});