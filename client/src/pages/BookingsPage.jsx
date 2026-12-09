import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  History,
  Search,
  X,
} from 'lucide-react';
import PageHeader from '../components/ui/PageHeader.jsx';
import { Card, CardHeader } from '../components/ui/Card.jsx';
import Button from '../components/ui/Button.jsx';
import Badge from '../components/ui/Badge.jsx';
import Input from '../components/ui/Input.jsx';
import Select from '../components/ui/Select.jsx';
import EmptyState from '../components/ui/EmptyState.jsx';
import { InlineLoader } from '../components/ui/Spinner.jsx';
import BookingHistoryModal from '../components/bookings/BookingHistoryModal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getErrorMessage } from '../api/client.js';
import { fetchBookingOptions, searchBookings } from '../api/bookings.js';
import { formatDate, formatDateTime } from '../lib/format.js';
import {
  BOOKING_STATUS_LABELS,
  BOOKING_STATUS_TONES,
} from '../lib/schedule.js';

const STATUSES = ['BOOKED', 'WAITLISTED', 'ATTENDED', 'NO_SHOW', 'CANCELLED'];

const SORTS = [
  { value: 'bookedAt:desc', label: 'Newest booking first' },
  { value: 'bookedAt:asc', label: 'Oldest booking first' },
  { value: 'session:asc', label: 'Session soonest' },
  { value: 'session:desc', label: 'Session latest' },
  { value: 'status:asc', label: 'Status A–Z' },
  { value: 'status:desc', label: 'Status Z–A' },
];

const PAGE_SIZES = [10, 20, 50];

function buildParams(filters, page, pageSize) {
  const params = {
    page,
    pageSize,
    sort: filters.sort,
    direction: filters.direction,
  };
  if (filters.search) params.search = filters.search;
  if (filters.classId) params.classId = filters.classId;
  if (filters.sessionId) params.sessionId = filters.sessionId;
  if (filters.status) params.status = filters.status;
  return params;
}

export default function BookingsPage() {
  const { isStaff } = useAuth();
  const [searchParams] = useSearchParams();

  const [searchInput, setSearchInput] = useState('');
  const [filters, setFilters] = useState(() => {
    // Dashboard tiles deep-link here with a status or class filter. Only accept
    // a status the server knows, so a hand-edited URL cannot send junk.
    const statusParam = searchParams.get('status');
    return {
      search: '',
      classId: searchParams.get('classId') ?? '',
      sessionId: searchParams.get('sessionId') ?? '',
      status: STATUSES.includes(statusParam) ? statusParam : '',
      sort: 'bookedAt',
      direction: 'desc',
    };
  });
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [bookings, setBookings] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: 20,
    total: 0,
    totalPages: 1,
    hasNextPage: false,
    hasPreviousPage: false,
  });
  const [options, setOptions] = useState({ classes: [], sessions: [] });
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [historyBookingId, setHistoryBookingId] = useState(null);

  // Debounce the text box so a request is not sent on every keystroke.
  useEffect(() => {
    const handle = setTimeout(() => {
      setFilters((previous) =>
        previous.search === searchInput
          ? previous
          : { ...previous, search: searchInput },
      );
      setPage(1);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  useEffect(() => {
    let cancelled = false;
    fetchBookingOptions()
      .then((data) => {
        if (!cancelled) setOptions(data);
      })
      .catch(() => {
        // The list still works without dropdown choices; leave them empty.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // A request counter keeps a slow earlier response from overwriting a newer
  // one when the user changes filters quickly.
  const requestRef = useRef(0);

  useEffect(
    () => () => {
      // Ignore any response that arrives after the page unmounts.
      requestRef.current += 1;
    },
    [],
  );

  const load = useCallback(async () => {
    const requestId = ++requestRef.current;
    setLoadError('');
    setLoading(true);
    try {
      const data = await searchBookings(buildParams(filters, page, pageSize));
      if (requestId !== requestRef.current) return;
      setBookings(data.bookings);
      setPagination(data.pagination);
      if (data.pagination.page !== page) setPage(data.pagination.page);
    } catch (error) {
      if (requestId === requestRef.current) {
        setLoadError(getErrorMessage(error, 'Unable to load bookings.'));
      }
    } finally {
      if (requestId === requestRef.current) setLoading(false);
    }
  }, [filters, page, pageSize]);

  useEffect(() => {
    load();
  }, [load]);

  const sessionChoices = useMemo(
    () =>
      filters.classId
        ? options.sessions.filter(
            (session) => session.classId === filters.classId,
          )
        : options.sessions,
    [filters.classId, options.sessions],
  );

  const hasFilters = Boolean(
    filters.search ||
      filters.classId ||
      filters.sessionId ||
      filters.status ||
      filters.sort !== 'bookedAt' ||
      filters.direction !== 'desc',
  );

  function updateFilter(key, value) {
    setFilters((previous) => {
      const next = { ...previous, [key]: value };
      if (key === 'classId' && next.sessionId) {
        const selected = options.sessions.find(
          (session) => session.id === next.sessionId,
        );
        if (!selected || (value && selected.classId !== value)) {
          next.sessionId = '';
        }
      }
      return next;
    });
    setPage(1);
  }

  function handleSort(value) {
    const [sort, direction] = value.split(':');
    setFilters((previous) => ({ ...previous, sort, direction }));
    setPage(1);
  }

  function clearFilters() {
    setSearchInput('');
    setFilters({
      search: '',
      classId: '',
      sessionId: '',
      status: '',
      sort: 'bookedAt',
      direction: 'desc',
    });
    setPage(1);
  }

  const from =
    pagination.total === 0
      ? 0
      : (pagination.page - 1) * pagination.pageSize + 1;
  const to = Math.min(
    pagination.total,
    pagination.page * pagination.pageSize,
  );

  return (
    <div>
      <PageHeader
        title="Bookings"
        description={
          isStaff
            ? 'Search every booking in the studio. Filtering, sorting and pagination all run on the server.'
            : 'Bookings for the sessions you lead or co-teach. Filtering, sorting and pagination all run on the server.'
        }
        actions={
          <Badge tone="neutral">
            {pagination.total} {pagination.total === 1 ? 'match' : 'matches'}
          </Badge>
        }
      />

      <Card>
        <CardHeader
          title="Find bookings"
          description="Search member name or email, then narrow by class, session or status."
          action={
            hasFilters ? (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="h-3.5 w-3.5" />
                Clear filters
              </Button>
            ) : null
          }
        />

        <div className="grid gap-3 border-b border-stone-200/80 px-5 py-4 sm:grid-cols-2 xl:grid-cols-5">
          <Input
            aria-label="Search member name or email"
            placeholder="Search name or email"
            prefix={<Search className="h-4 w-4" />}
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            className="sm:col-span-2 xl:col-span-1"
          />
          <Select
            aria-label="Filter by class"
            value={filters.classId}
            onChange={(event) => updateFilter('classId', event.target.value)}
          >
            <option value="">All classes</option>
            {options.classes.map((classRow) => (
              <option key={classRow.id} value={classRow.id}>
                {classRow.title}
                {classRow.archived ? ' (archived)' : ''}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by session"
            value={filters.sessionId}
            onChange={(event) => updateFilter('sessionId', event.target.value)}
          >
            <option value="">All sessions</option>
            {sessionChoices.map((session) => (
              <option key={session.id} value={session.id}>
                {formatDate(session.date)} · {session.startTime} ·{' '}
                {session.classTitle}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Filter by status"
            value={filters.status}
            onChange={(event) => updateFilter('status', event.target.value)}
          >
            <option value="">Any status</option>
            {STATUSES.map((status) => (
              <option key={status} value={status}>
                {BOOKING_STATUS_LABELS[status]}
              </option>
            ))}
          </Select>
          <Select
            aria-label="Sort bookings"
            value={`${filters.sort}:${filters.direction}`}
            onChange={(event) => handleSort(event.target.value)}
          >
            {SORTS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </Select>
        </div>

        {loading ? (
          <InlineLoader label="Loading bookings…" />
        ) : loadError ? (
          <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
            <p className="text-sm text-red-600">{loadError}</p>
            <Button variant="secondary" size="sm" onClick={load}>
              Try again
            </Button>
          </div>
        ) : bookings.length === 0 ? (
          <EmptyState
            icon={CalendarCheck}
            title={hasFilters ? 'No bookings match' : 'No bookings yet'}
            description={
              hasFilters
                ? 'Try a different search or clear the filters.'
                : 'Bookings appear here once members are booked into sessions.'
            }
            action={
              hasFilters ? (
                <Button variant="secondary" size="sm" onClick={clearFilters}>
                  Clear filters
                </Button>
              ) : null
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Class and session</th>
                  <th>Status</th>
                  <th>Booked</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {bookings.map((booking) => (
                  <tr
                    key={booking.id}
                    className="transition hover:bg-stone-50/70"
                  >
                    <td>
                      <p className="font-medium text-ink-900">
                        {booking.member.name}
                      </p>
                      <p className="text-xs text-ink-500">
                        {booking.member.email}
                      </p>
                    </td>
                    <td>
                      <p className="font-medium text-ink-900">
                        {booking.session.class.title}
                      </p>
                      <p className="text-xs text-ink-500">
                        {formatDate(booking.session.date)} ·{' '}
                        {booking.session.startTime} ·{' '}
                        {booking.session.room.name}
                      </p>
                    </td>
                    <td>
                      <Badge
                        tone={
                          BOOKING_STATUS_TONES[booking.status] ?? 'neutral'
                        }
                      >
                        {BOOKING_STATUS_LABELS[booking.status] ?? booking.status}
                      </Badge>
                    </td>
                    <td className="whitespace-nowrap text-xs text-ink-500">
                      {formatDateTime(booking.bookedAt)}
                    </td>
                    <td className="text-right">
                      <div className="flex flex-wrap items-center justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setHistoryBookingId(booking.id)}
                          title="View the append-only booking history"
                        >
                          <History className="h-3.5 w-3.5" />
                          History
                        </Button>
                        {isStaff ? (
                          <Link
                            to={`/classes/${booking.session.class.id}`}
                            className="inline-flex items-center gap-1 px-2 text-xs font-medium text-brand-700 underline-offset-2 hover:underline"
                          >
                            Open class
                            <ExternalLink className="h-3 w-3" />
                          </Link>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-stone-200/80 px-5 py-3">
          <p className="text-xs text-ink-500">
            {pagination.total === 0
              ? 'No matches'
              : `Showing ${from}–${to} of ${pagination.total}`}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <Select
              aria-label="Rows per page"
              className="w-28"
              value={pageSize}
              onChange={(event) => {
                setPageSize(Number(event.target.value));
                setPage(1);
              }}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size} / page
                </option>
              ))}
            </Select>
            <span className="text-xs text-ink-500">
              Page {pagination.page} of {pagination.totalPages}
            </span>
            <Button
              variant="secondary"
              size="sm"
              disabled={!pagination.hasPreviousPage}
              onClick={() => setPage(pagination.page - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Previous
            </Button>
            <Button
              variant="secondary"
              size="sm"
              disabled={!pagination.hasNextPage}
              onClick={() => setPage(pagination.page + 1)}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </Card>

      <BookingHistoryModal
        open={Boolean(historyBookingId)}
        onClose={() => setHistoryBookingId(null)}
        bookingId={historyBookingId}
      />
    </div>
  );
}
