# Google Books fixtures (hand-written)

Google's keyless quota was exhausted when the other fixtures were recorded, so these files are
written by hand in the documented `volumes` response format
(https://developers.google.com/books/docs/v1/reference/volumes). Replace them with recordings once a
`GOOGLE_BOOKS_API_KEY` exists. The Open Library fixtures next door are real recordings.

- `search-piranesi.json`: three volumes. `gvolPiranesiHB` shares ISBN 9781526622440 with an Open
  Library edition; `gvolPiranesiPB` has a made-up but valid ISBN (978-0-00-000000-2) that Open
  Library doesn't list; the third has no id and must be skipped.
