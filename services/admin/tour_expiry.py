"""Time-dependent publication for native tour departures and their options."""

from .ticket_lifecycle import local_departure_cutoff


def option_rows(value):
    return [row for row in value if isinstance(row, dict)] if isinstance(value, list) else []


def leg_is_current(day, clock, at):
    cutoff = local_departure_cutoff(day, clock) or local_departure_cutoff(day)
    return cutoff is not None and cutoff > at


def is_current(departure, at, option=None):
    option = option or {}
    outgoing = option.get('outbound_time') or departure.get('departure_time')
    returning = option.get('return_time') or departure.get('return_departure_time')
    return leg_is_current(departure.get('departure'), outgoing, at) and (
        not departure.get('return_date') or leg_is_current(departure['return_date'], returning, at)
    )


def current_tour_details(details, at):
    departures = details.get('departures')
    if not isinstance(departures, list) or not departures:
        return details

    transports = {}
    if details.get('price_mode') == 'configurable':
        for option in option_rows(details.get('transport_options')):
            transports.setdefault(option.get('departure_id'), []).append(option)
    available_departures = []
    available_transport_ids = set()
    for departure in option_rows(departures):
        choices = transports.get(departure.get('external_id'), [])
        if choices:
            future = [option for option in choices if is_current(departure, at, option)]
            available_transport_ids.update(option.get('external_id') for option in future)
            if future:
                available_departures.append(departure)
        elif is_current(departure, at):
            available_departures.append(departure)

    departure_ids = {row.get('external_id') for row in available_departures}
    result = {**details, 'departures': available_departures}
    for field in ('transport_options', 'hotel_options', 'dated_rates'):
        if field in details:
            result[field] = [row for row in option_rows(details[field]) if row.get('departure_id') in departure_ids]
    if transports:
        result['transport_options'] = [row for row in result['transport_options']
                                       if row.get('external_id') in available_transport_ids]
        if 'hotel_options' in result:
            result['hotel_options'] = [row for row in result['hotel_options']
                                       if not row.get('transport_id') or row['transport_id'] in available_transport_ids]
    return result
