class PaginationHelper {
  getPaginationRowsOptions(totalCount, currLen) {
    if (parseInt(totalCount) === currLen) return [totalCount];
    return [currLen];
  }
}

export default new PaginationHelper();
