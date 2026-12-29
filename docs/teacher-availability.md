# Teacher availability

The **Teacher availability** tab appears beside Calendar in the main navigation for administrators. The English page lives at `/teacher-availability` and the Arabic page at `/ar/teacher-availability`. Both use Cairo time.

## Planning hours

Choose **Add availability**, click an empty cell, or drag across empty cells in a teacher’s column. Pick a date for a single occurrence or select **Repeat every week** and one or more weekdays. Each weekday is an independent repeating pattern. Editing or removing a weekday affects that weekday across all weeks. To see the original working hours even when bookings cover them, open the teacher’s week and select the day above the column.

The calendar uses the existing teacher profile availability records. Weekly patterns have no start or end date. One-off hours add availability on a date. They do not cancel weekly hours. New hours use Cairo time. Existing hours in another time zone appear in Cairo time on the grid and use their original zone in the editor.

These changes do not publish appointment slots to learners or move any bookings. Public trial slots remain managed under Free sessions.

## One teacher's week

Choose a teacher in the row of names, or select a name above a column, to see that teacher's week: free hours in their color, lessons striped with the learner's name, and trials dark with a star. A pale band behind a booking means it falls inside working hours. Select a booking for its exact time and a link to the lesson. Totals at the top count this teacher and week only. The address keeps the teacher (`?teacher=ID`), so Back, refresh and shared links work. **Everyone** returns to the whole team.

## Reading the calendar

- Each colored block shows free time. Dark blocks with a star are trials. Striped blocks represent other lessons and buffers.
- Select a number in **Free** to see who is available across the whole roster, including teachers on other pages. Any overlapping session or buffer blocks that half hour. Open a session for its exact times.
- **Week** shows all seven days. On small screens or with larger teams, the cells show free teacher counts and trial counts. Choose a cell to see names or a date to open that day.
- **Unassigned** lists trials without a teacher. The calendar includes reservations before a classroom exists, linked trials at the classroom’s current time and teacher, and standalone trial sessions. Canceled entries are excluded. A linked trial appears once.
- The visible page refreshes every 30 seconds and when the tab regains focus. Select the refresh icon for an immediate update.

## Release

Deploy the backend and frontend together, backend first. The authenticated API is mounted at `/api/teacher-availability`. No new migration or background worker is required.
