# Checklists

Lists have a custom title and can contain custom text items, inventory bins, or both. A custom-only list does not require any bins. Lists still belong to an authenticated user's home inventory.

Create a list with `POST /api/mobile/v1/homes/:homeId/checklists`:

```json
{
  "title": "Travel preparation",
  "entries": [
    { "title": "Pack passport", "checked": false },
    { "container": "<existing-bin-id>", "checked": false }
  ]
}
```

Use only text entries for a custom-only list, only container entries for a bin list, or an empty entries array to start an empty list. Custom titles are trimmed; blank entries are rejected. Referenced bins must be accessible and belong to the same home.

`PATCH /api/mobile/v1/checklists/:id` accepts `title`, `entries`, or both. Sending a title alone preserves the entries. Sending entries replaces the full array: preserve entries you want to keep, update their checked state or custom title, or omit an entry to remove it. Repeated custom item titles are allowed and represent separate entries.

`DELETE /api/mobile/v1/checklists/:id` deletes the list. Removing an entry or deleting a list does not delete inventory bins.

All operations require authentication and enforce the collection's access controls. The schema and endpoint changes must be running on the backend used by the app; rebuilding the mobile app alone does not update a remote backend.
