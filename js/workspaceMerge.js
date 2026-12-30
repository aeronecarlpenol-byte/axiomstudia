/** Merge independent edits while preserving record IDs and explicit deletions. */
export function mergeWorkspaces(base, local, remote, prefer = 'local') {
  const missing = Symbol('missing');
  const changes = [];
  const known = base != null;
  const equal = (a, b) => {
    if (a === missing || b === missing) return a === b;
    const stable = value => JSON.stringify(value, (_, item) => item && typeof item === 'object' && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]])) : item);
    return stable(a) === stable(b);
  };
  const object = value => value !== missing && value !== null && typeof value === 'object' && !Array.isArray(value);
  const merge = (original, left, right, path = []) => {
    if (equal(left, right)) return left;
    if (known && equal(left, original)) return right;
    if (known && equal(right, original)) return left;
    if (object(left) && object(right) && (object(original) || original === missing)) {
      const result = Object.create(null);
      for (const key of new Set([...Object.keys(left), ...Object.keys(right), ...Object.keys(original === missing ? {} : original)])) {
        const value = merge(original !== missing && Object.hasOwn(original, key) ? original[key] : missing,
          Object.hasOwn(left, key) ? left[key] : missing, Object.hasOwn(right, key) ? right[key] : missing, [...path, key]);
        if (value !== missing) result[key] = value;
      }
      return result;
    }
    const records = value => Array.isArray(value) && value.every(item => object(item) && typeof item.id === 'string') && new Set(value.map(item => item.id)).size === value.length;
    if (records(left) && records(right) && (records(original) || original === missing)) {
      const before = new Map((original === missing ? [] : original).map(item => [item.id, item]));
      const a = new Map(left.map(item => [item.id, item]));
      const b = new Map(right.map(item => [item.id, item]));
      const result = [];
      for (const id of new Set([...a.keys(), ...b.keys(), ...before.keys()])) {
        const value = merge(before.has(id) ? before.get(id) : missing, a.has(id) ? a.get(id) : missing, b.has(id) ? b.get(id) : missing, [...path, id]);
        if (value !== missing) result.push(value);
      }
      return result;
    }
    const index = changes.length;
    const canCombine = path.length === 3 && path[0] === 'topics' && path[2] === 'content'
      && typeof left === 'string' && typeof right === 'string';
    changes.push({ path, canCombine, local: left === missing ? undefined : left, remote: right === missing ? undefined : right });
    const choice = Array.isArray(prefer) ? prefer[index] : prefer;
    if (choice === 'both' && canCombine) return left + '<hr><h2>Cloud copy</h2>' + right;
    if (!['local', 'remote'].includes(choice)) throw new Error('Choose a version for each difference.');
    return choice === 'remote' ? right : left;
  };
  const value = merge(known ? base : missing, local, remote);
  return { value, conflicts: changes.length, changes };
}
