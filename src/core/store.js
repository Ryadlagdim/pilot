// Minimal collection store with optional persistence. Packs keep their data here.

export class Store {
  constructor(data = {}, onChange = null) {
    this.data = data;
    this.onChange = onChange;
  }
  col(name) {
    if (!this.data[name]) this.data[name] = [];
    return this.data[name];
  }
  nextId(name) {
    return this.col(name).reduce((m, r) => Math.max(m, r.id || 0), 0) + 1;
  }
  get(name, id) {
    return this.col(name).find((r) => r.id === id) || null;
  }
  insert(name, row) {
    const rec = { id: this.nextId(name), ...row };
    this.col(name).push(rec);
    this.changed();
    return rec;
  }
  update(name, id, patch) {
    const r = this.get(name, id);
    if (!r) throw new Error(`${name} #${id} not found`);
    Object.assign(r, patch);
    this.changed();
    return r;
  }
  remove(name, id) {
    const a = this.col(name);
    const i = a.findIndex((r) => r.id === id);
    if (i >= 0) a.splice(i, 1);
    this.changed();
  }
  changed() {
    if (this.onChange) this.onChange(this.data);
  }
  toJSON() {
    return this.data;
  }
}
