/** Escapes LIKE wildcards so a search for "100%" or "a_b" matches those characters literally. */
const escapeLike = (text) => text.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * The PostgREST `or` filter for a search term over title, author and description.
 * Each value is double-quoted so commas and parentheses cannot split the filter; the backslashes
 * and quotes of the LIKE pattern are escaped again for that quoted layer.
 */
function searchFilter(term) {
  const pattern = `%${escapeLike(term)}%`.replace(/[\\"]/g, (c) => `\\${c}`);
  return ['title', 'author', 'description'].map((column) => `${column}.ilike."${pattern}"`).join(',');
}

module.exports = { escapeLike, searchFilter };
