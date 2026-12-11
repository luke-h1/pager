export interface RoomCursor {
  toArray(): readonly object[];
}

export interface RoomSql {
  exec(query: string, ...bindings: (number | string | null)[]): RoomCursor;
}
