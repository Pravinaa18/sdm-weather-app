/* global document, window, navigator, fetch, AbortController, AbortSignal, DOMException, Intl */
(() => {
  'use strict';

  const GEOCODE_ENDPOINT = 'https://geocoding-api.open-meteo.com/v1/search';
  const FORECAST_ENDPOINT = 'https://api.open-meteo.com/v1/forecast';
  const REQUEST_TIMEOUT_MS = 10000;
  const CACHE_TTL_MS = 10 * 60 * 1000;

  const FORECAST_FIELDS =
    'temperature_2m,relative_humidity_2m,apparent_temperature,is_day,precipitation,weather_code,wind_speed_10m';
  const DAILY_FIELDS = 'weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max';

  const el = {
    form: document.getElementById('search-form'),
    input: document.getElementById('city-input'),
    searchBtn: document.getElementById('search-btn'),
    geoBtn: document.getElementById('geo-btn'),
    unitBtns: Array.from(document.querySelectorAll('.unit-btn')),
    chips: Array.from(document.querySelectorAll('.chip')),
    liveStatus: document.getElementById('live-status'),
    emptyView: document.getElementById('empty-view'),
    loadingView: document.getElementById('loading-view'),
    errorPanel: document.getElementById('error-panel'),
    errorTitle: document.getElementById('error-title'),
    errorMessage: document.getElementById('error-message'),
    retryBtn: document.getElementById('retry-btn'),
    dismissBtn: document.getElementById('dismiss-btn'),
    weatherView: document.getElementById('weather-view'),
    location: document.getElementById('location'),
    localTime: document.getElementById('local-time'),
    conditionBadge: document.getElementById('condition-badge'),
    weatherIcon: document.getElementById('weather-icon'),
    temperature: document.getElementById('temperature'),
    highLow: document.getElementById('high-low'),
    condition: document.getElementById('condition'),
    feels: document.getElementById('metric-feels'),
    humidity: document.getElementById('metric-humidity'),
    wind: document.getElementById('metric-wind'),
    precip: document.getElementById('metric-precip'),
    rainChanceToday: document.getElementById('rain-chance-today'),
    forecastList: document.getElementById('forecast-list'),
  };

  // WMO weather interpretation codes used by Open-Meteo.
  const WEATHER_CODES = {
    0: { label: 'Clear sky', icon: 'clear', theme: 'clear' },
    1: { label: 'Mainly clear', icon: 'partly', theme: 'clear' },
    2: { label: 'Partly cloudy', icon: 'partly', theme: 'cloudy' },
    3: { label: 'Overcast', icon: 'cloud', theme: 'cloudy' },
    45: { label: 'Foggy', icon: 'fog', theme: 'fog' },
    48: { label: 'Rime fog', icon: 'fog', theme: 'fog' },
    51: { label: 'Light drizzle', icon: 'drizzle', theme: 'rain' },
    53: { label: 'Drizzle', icon: 'drizzle', theme: 'rain' },
    55: { label: 'Dense drizzle', icon: 'drizzle', theme: 'rain' },
    56: { label: 'Freezing drizzle', icon: 'drizzle', theme: 'snow' },
    57: { label: 'Freezing drizzle', icon: 'drizzle', theme: 'snow' },
    61: { label: 'Light rain', icon: 'rain', theme: 'rain' },
    63: { label: 'Rain', icon: 'rain', theme: 'rain' },
    65: { label: 'Heavy rain', icon: 'rain', theme: 'rain' },
    66: { label: 'Freezing rain', icon: 'rain', theme: 'snow' },
    67: { label: 'Freezing rain', icon: 'rain', theme: 'snow' },
    71: { label: 'Light snow', icon: 'snow', theme: 'snow' },
    73: { label: 'Snow', icon: 'snow', theme: 'snow' },
    75: { label: 'Heavy snow', icon: 'snow', theme: 'snow' },
    77: { label: 'Snow grains', icon: 'snow', theme: 'snow' },
    80: { label: 'Rain showers', icon: 'rain', theme: 'rain' },
    81: { label: 'Rain showers', icon: 'rain', theme: 'rain' },
    82: { label: 'Heavy rain showers', icon: 'rain', theme: 'rain' },
    85: { label: 'Snow showers', icon: 'snow', theme: 'snow' },
    86: { label: 'Heavy snow showers', icon: 'snow', theme: 'snow' },
    95: { label: 'Thunderstorm', icon: 'storm', theme: 'storm' },
    96: { label: 'Storm with hail', icon: 'storm', theme: 'storm' },
    99: { label: 'Storm with hail', icon: 'storm', theme: 'storm' },
  };

  const ICONS = {
    clear: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">
      <circle cx="32" cy="32" r="12" fill="currentColor" fill-opacity="0.25"/>
      <path d="M32 4v7M32 53v7M4 32h7M53 32h7M12.2 12.2l5 5M46.8 46.8l5 5M51.8 12.2l-5 5M17.2 46.8l-5 5"/>
    </svg>`,
    moon: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M46 42A20 20 0 0 1 22 18a20 20 0 1 0 24 24Z" fill="currentColor" fill-opacity="0.2"/>
      <path d="m49 10 1.5 4L54 15.5l-3.5 1.5L49 21l-1.5-4L44 15.5l3.5-1.5L49 10Z" fill="currentColor"/>
    </svg>`,
    partly: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <circle cx="24" cy="24" r="9" fill="currentColor" fill-opacity="0.25"/>
      <path d="M24 5v5M5 24h5M10.5 10.5l3.5 3.5M37.5 10.5 34 14"/>
      <path d="M23 48h26a9 9 0 0 0 0-18 13 13 0 0 0-24-4 10 10 0 0 0-2 22Z" fill="#e2e8f0" fill-opacity="0.35"/>
    </svg>`,
    partlyNight: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M25 30A11 11 0 0 1 14 15a11 11 0 1 0 15 15Z" fill="currentColor" fill-opacity="0.25"/>
      <path d="M23 48h26a9 9 0 0 0 0-18 13 13 0 0 0-24-4 10 10 0 0 0-2 22Z" fill="#e2e8f0" fill-opacity="0.35"/>
    </svg>`,
    cloud: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 48h29a10 10 0 0 0 1-20 15 15 0 0 0-28-4 11 11 0 0 0-2 24Z" fill="#e2e8f0" fill-opacity="0.3"/>
    </svg>`,
    fog: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 38h29a9 9 0 0 0 1-18 14 14 0 0 0-26-4 10 10 0 0 0-4 22Z" fill="#e2e8f0" fill-opacity="0.3"/>
      <path d="M10 46h44M16 54h32"/>
    </svg>`,
    drizzle: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 37h29a9 9 0 0 0 1-18 14 14 0 0 0-26-4 10 10 0 0 0-4 22Z" fill="#e2e8f0" fill-opacity="0.3"/>
      <path d="M23 44l-2 6M34 44l-2 6M45 44l-2 6" stroke="#7dd3fc"/>
    </svg>`,
    rain: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 37h29a9 9 0 0 0 1-18 14 14 0 0 0-26-4 10 10 0 0 0-4 22Z" fill="#e2e8f0" fill-opacity="0.3"/>
      <path d="M22 43l-4 10M33 43l-4 10M44 43l-4 10" stroke="#7dd3fc"/>
    </svg>`,
    snow: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 37h29a9 9 0 0 0 1-18 14 14 0 0 0-26-4 10 10 0 0 0-4 22Z" fill="#e2e8f0" fill-opacity="0.3"/>
      <path d="M22 46h.01M33 50h.01M44 46h.01M27 55h.01M39 55h.01" stroke="#bae6fd" stroke-width="5"/>
    </svg>`,
    storm: `<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
      <path d="M18 35h29a9 9 0 0 0 1-18 14 14 0 0 0-26-4 10 10 0 0 0-4 22Z" fill="#cbd5e1" fill-opacity="0.3"/>
      <path d="m34 37-8 12h8l-4 11 13-15h-8l4-8Z" fill="#fde68a" stroke="#fde68a"/>
    </svg>`,
  };

  class AppError extends Error {
    constructor(code, title, message) {
      super(message);
      this.name = 'AppError';
      this.code = code;
      this.title = title;
    }
  }

  const geocodeCache = new Map();
  const forecastCache = new Map();
  const state = {
    unit: 'C',
    view: 'empty',
    previousView: 'empty',
    current: null, // { place, data }
    lastRequest: null,
    activeController: null,
  };

  function cacheGet(cache, key) {
    const entry = cache.get(key);
    if (!entry) return null;
    if (Date.now() - entry.ts > CACHE_TTL_MS) {
      cache.delete(key);
      return null;
    }
    return entry.value;
  }

  function cacheSet(cache, key, value) {
    cache.set(key, { value, ts: Date.now() });
  }

  function announce(message) {
    el.liveStatus.textContent = '';
    // A fresh text node ensures repeated announcements are read by screen readers.
    window.requestAnimationFrame(() => {
      el.liveStatus.textContent = message;
    });
  }

  function setView(view) {
    state.view = view;
    el.emptyView.hidden = view !== 'empty';
    el.loadingView.hidden = view !== 'loading';
    el.errorPanel.hidden = view !== 'error';
    el.weatherView.hidden = view !== 'weather';
    el.searchBtn.textContent = view === 'loading' ? 'Searching…' : 'Search';
  }

  function showError(error) {
    const friendly = error instanceof AppError
      ? error
      : new AppError('unknown', 'Something went wrong', 'We could not load the weather right now. Please try again.');
    if (state.view !== 'error' && state.view !== 'loading') state.previousView = state.view;
    el.errorTitle.textContent = friendly.title;
    el.errorMessage.textContent = friendly.message;
    el.retryBtn.hidden = !state.lastRequest;
    setView('error');
    announce(`${friendly.title}. ${friendly.message}`);
  }

  /**
   * Fetches JSON with a timeout and support for cancelling an in-flight request.
   */
  async function requestJSON(url, parentSignal) {
    const controller = new AbortController();
    let timedOut = false;
    const timer = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, REQUEST_TIMEOUT_MS);
    const onParentAbort = () => controller.abort();
    if (parentSignal) parentSignal.addEventListener('abort', onParentAbort, { once: true });

    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        if (response.status === 429) {
          throw new AppError('rate_limit', 'Too many requests', 'The weather service is busy right now. Wait a moment and try again.');
        }
        if (response.status >= 500) {
          throw new AppError('server', 'Weather service unavailable', 'The weather service is having trouble right now (HTTP ' + response.status + '). Please try again shortly.');
        }
        throw new AppError('http', 'Request failed', 'The weather service returned HTTP ' + response.status + '.');
      }
      return await response.json();
    } catch (error) {
      if (timedOut) {
        throw new AppError('timeout', 'Request timed out', 'The weather service took too long to respond. Check your connection and try again.');
      }
      if (error instanceof AppError) throw error;
      if (error && error.name === 'AbortError') throw error; // Cancelled by caller; handled there.
      throw new AppError(
        'network',
        navigator.onLine === false ? 'You appear to be offline' : 'Cannot reach the weather service',
        'Check your internet connection and try again.'
      );
    } finally {
      window.clearTimeout(timer);
      if (parentSignal) parentSignal.removeEventListener('abort', onParentAbort);
    }
  }

  async function geocodeCity(query, signal) {
    const key = query.trim().toLowerCase();
    const cached = cacheGet(geocodeCache, key);
    if (cached) return cached;

    const url = `${GEOCODE_ENDPOINT}?name=${encodeURIComponent(query.trim())}&count=5&language=en&format=json`;
    const data = await requestJSON(url, signal);
    if (data.error) {
      throw new AppError('geocode', 'Could not find that city', typeof data.reason === 'string' ? data.reason : 'Try a different city name.');
    }
    const results = Array.isArray(data.results) ? data.results : [];
    if (results.length === 0) {
      throw new AppError('not_found', 'City not found', `We couldn't find "${query.trim()}". Try another spelling or a nearby city.`);
    }

    // Prefer an exact name match with the largest population; otherwise use the top hit.
    const exact = results.filter((r) => typeof r.name === 'string' && r.name.toLowerCase() === key);
    const chosen = (exact.length ? exact : results).slice().sort((a, b) => (b.population || 0) - (a.population || 0))[0];
    cacheSet(geocodeCache, key, chosen);
    return chosen;
  }

  async function fetchForecast(lat, lon, signal) {
    const key = `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;
    const cached = cacheGet(forecastCache, key);
    if (cached) return cached;

    const url =
      `${FORECAST_ENDPOINT}?latitude=${encodeURIComponent(key.split(',')[0])}&longitude=${encodeURIComponent(key.split(',')[1])}` +
      `&current=${FORECAST_FIELDS}&daily=${DAILY_FIELDS}&timezone=auto&forecast_days=7`;
    const data = await requestJSON(url, signal);
    const current = data && data.current;
    const daily = data && data.daily;
    if (
      !current || typeof current.temperature_2m !== 'number' ||
      !daily || !Array.isArray(daily.time) || daily.time.length === 0
    ) {
      throw new AppError('invalid_data', 'Unexpected response', 'The weather service sent data we could not read. Please try again.');
    }
    cacheSet(forecastCache, key, data);
    return data;
  }

  function formatPlace(place) {
    const parts = [place.name, place.admin1, place.country];
    // Avoid repeating the city name when admin1 is the same (e.g. "Berlin, Berlin").
    const primary = (place.name || '').toLowerCase();
    return parts
      .filter((part, index) => typeof part === 'string' && part.trim() && (index === 0 || part.trim().toLowerCase() !== primary))
      .join(', ');
  }

  function weatherInfo(code, isDay) {
    const info = WEATHER_CODES[code] || { label: 'Unknown conditions', icon: 'cloud', theme: 'cloudy' };
    let iconKey = info.icon;
    if (iconKey === 'clear' && isDay === 0) iconKey = 'moon';
    if (iconKey === 'partly' && isDay === 0) iconKey = 'partlyNight';
    return info;
  }

  function themeFor(code, isDay) {
    const { theme } = weatherInfo(code, isDay);
    if (theme === 'clear') return isDay === 0 ? 'clear-night' : 'clear-day';
    return theme;
  }

  function iconFor(code, isDay) {
    return ICONS[weatherInfo(code, isDay).icon] || ICONS.cloud;
  }

  function formatTemp(celsius, withUnit) {
    if (typeof celsius !== 'number' || Number.isNaN(celsius)) return '—';
    const value = state.unit === 'F' ? celsius * 9 / 5 + 32 : celsius;
    return `${Math.round(value)}°${withUnit ? state.unit : ''}`;
  }

  function formatWind(kmh) {
    if (typeof kmh !== 'number' || Number.isNaN(kmh)) return '—';
    return state.unit === 'F'
      ? `${Math.round(kmh * 0.621371)} mph`
      : `${Math.round(kmh)} km/h`;
  }

  function formatPrecip(mm) {
    if (typeof mm !== 'number' || Number.isNaN(mm)) return '—';
    return state.unit === 'F'
      ? `${(mm / 25.4).toFixed(2)} in`
      : `${mm.toFixed(1)} mm`;
  }

  function formatLocalTime(timezone) {
    if (!timezone) return '';
    try {
      return new Intl.DateTimeFormat(undefined, {
        timeZone: timezone,
        weekday: 'short',
        hour: 'numeric',
        minute: '2-digit',
      }).format(new Date());
    } catch {
      return '';
    }
  }

  function formatDayLabel(dateStr, index) {
    const parsed = new Date(`${dateStr}T12:00:00Z`);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    if (index === 0) return 'Today';
    if (index === 1) return 'Tomorrow';
    return new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' }).format(parsed);
  }

  function renderWeather() {
    if (!state.current) return;
    const { place, data } = state.current;
    const cur = data.current;
    const daily = data.daily;

    document.body.dataset.theme = themeFor(cur.weather_code, cur.is_day);
    el.location.textContent = place.name || 'Your location';
    el.localTime.textContent = formatLocalTime(data.timezone);
    el.conditionBadge.textContent = place.country || (place.latitude != null ? 'Current location' : 'Live weather');
    el.weatherIcon.innerHTML = iconFor(cur.weather_code, cur.is_day);
    el.temperature.textContent = formatTemp(cur.temperature_2m, true);
    el.condition.textContent = weatherInfo(cur.weather_code, cur.is_day).label;
    el.highLow.textContent = `H: ${formatTemp(daily.temperature_2m_max[0], true)}   L: ${formatTemp(daily.temperature_2m_min[0], true)}`;

    el.feels.textContent = formatTemp(cur.apparent_temperature, true);
    el.humidity.textContent = typeof cur.relative_humidity_2m === 'number' ? `${Math.round(cur.relative_humidity_2m)}%` : '—';
    el.wind.textContent = formatWind(cur.wind_speed_10m);
    el.precip.textContent = formatPrecip(cur.precipitation);

    const todayRain = daily.precipitation_probability_max && daily.precipitation_probability_max[0];
    el.rainChanceToday.textContent = typeof todayRain === 'number' ? `Today: ${Math.round(todayRain)}% chance of rain` : '';

    const mins = daily.temperature_2m_min.filter((n) => typeof n === 'number');
    const maxs = daily.temperature_2m_max.filter((n) => typeof n === 'number');
    const allMin = mins.length ? Math.min(...mins) : 0;
    const allMax = maxs.length ? Math.max(...maxs) : 1;
    const range = Math.max(allMax - allMin, 1);

    el.forecastList.replaceChildren();
    daily.time.forEach((dateStr, index) => {
      const max = daily.temperature_2m_max[index];
      const min = daily.temperature_2m_min[index];
      const code = daily.weather_code[index];
      const rain = daily.precipitation_probability_max && daily.precipitation_probability_max[index];

      const li = document.createElement('li');
      li.className = 'forecast-day';

      const name = document.createElement('span');
      name.className = 'forecast-name';
      name.textContent = formatDayLabel(dateStr, index);
      name.title = dateStr;

      const icon = document.createElement('span');
      icon.className = 'forecast-icon';
      icon.innerHTML = iconFor(code, 1);

      const rainEl = document.createElement('span');
      rainEl.className = 'forecast-rain';
      rainEl.textContent = typeof rain === 'number' ? `${Math.round(rain)}%` : '—';
      rainEl.title = 'Chance of precipitation';

      const temps = document.createElement('span');
      temps.className = 'forecast-temps';

      const minEl = document.createElement('span');
      minEl.className = 'temp-min';
      minEl.textContent = formatTemp(min, false);

      const bar = document.createElement('span');
      bar.className = 'temp-bar';
      bar.setAttribute('aria-hidden', 'true');
      const fill = document.createElement('span');
      fill.className = 'temp-bar-fill';
      if (typeof min === 'number' && typeof max === 'number') {
        fill.style.left = `${Math.max(0, Math.min(100, ((min - allMin) / range) * 100))}%`;
        fill.style.width = `${Math.max(8, ((max - min) / range) * 100)}%`;
      }
      bar.appendChild(fill);

      const maxEl = document.createElement('strong');
      maxEl.textContent = formatTemp(max, false);

      temps.append(minEl, bar, maxEl);
      li.append(name, icon, rainEl, temps);
      el.forecastList.appendChild(li);
    });

    setView('weather');
  }

  function parseCoordinatesError(error) {
    switch (error && error.code) {
      case 1:
        return new AppError('geo_denied', 'Location access denied', 'Allow location access in your browser settings, or search for a city instead.');
      case 2:
        return new AppError('geo_unavailable', 'Location unavailable', 'Your position could not be determined. Please try again or search for a city.');
      case 3:
        return new AppError('geo_timeout', 'Location request timed out', 'Finding your location took too long. Please try again.');
      default:
        return new AppError('geo_error', 'Could not get your location', 'Please try again or search for a city instead.');
    }
  }

  function getBrowserPosition() {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new AppError('geo_unsupported', 'Geolocation not supported', 'Your browser does not support location access. Search for a city instead.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (position) => resolve({
          latitude: position.coords.latitude,
          longitude: position.coords.longitude,
        }),
        (error) => reject(parseCoordinatesError(error)),
        { timeout: 10000, maximumAge: 600000 }
      );
    });
  }

  async function load(request) {
    // Cancel any previous in-flight request so stale results never overwrite new ones.
    if (state.activeController) state.activeController.abort();
    const controller = new AbortController();
    state.activeController = controller;
    state.lastRequest = request;

    setView('loading');
    announce('Loading weather…');

    try {
      let place;
      let data;

      if (request.type === 'city') {
        announce(`Loading weather for ${request.query}…`);
        place = await geocodeCity(request.query, controller.signal);
        data = await fetchForecast(place.latitude, place.longitude, controller.signal);
      } else {
        const coords = await getBrowserPosition();
        if (controller.signal.aborted) return;
        const label = `Your location (${coords.latitude.toFixed(2)}, ${coords.longitude.toFixed(2)})`;
        place = { name: label, country: 'Current location', latitude: coords.latitude, longitude: coords.longitude };
        data = await fetchForecast(coords.latitude, coords.longitude, controller.signal);
      }

      if (controller.signal.aborted) return;
      state.current = { place, data };
      renderWeather();
      announce(`Weather for ${formatPlace(place)}: ${weatherInfo(data.current.weather_code, data.current.is_day).label}, ${formatTemp(data.current.temperature_2m, true)}.`);
    } catch (error) {
      if (controller.signal.aborted) return; // Superseded by a newer request.
      showError(error);
    } finally {
      if (state.activeController === controller) state.activeController = null;
    }
  }

  // --- Event wiring ---

  el.form.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = el.input.value.trim();
    if (!query) {
      showError(new AppError('empty', 'Enter a city name', 'Type a city such as "Tokyo" or "Lisbon" to look up its weather.'));
      el.retryBtn.hidden = true;
      el.input.focus();
      return;
    }
    load({ type: 'city', query });
  });

  el.chips.forEach((chip) => {
    chip.addEventListener('click', () => {
      const city = chip.dataset.city;
      el.input.value = city;
      load({ type: 'city', query: city });
    });
  });

  el.geoBtn.addEventListener('click', () => load({ type: 'coords' }));

  el.retryBtn.addEventListener('click', () => {
    if (state.lastRequest) load(state.lastRequest);
  });

  el.dismissBtn.addEventListener('click', () => {
    setView(state.previousView === 'weather' && state.current ? 'weather' : 'empty');
    el.input.focus();
  });

  el.unitBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const unit = btn.dataset.unit;
      if (unit === state.unit) return;
      state.unit = unit;
      el.unitBtns.forEach((b) => {
        const active = b.dataset.unit === unit;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', String(active));
      });
      renderWeather();
    });
  });

  // Refresh the city's local clock once a minute without calling the API.
  window.setInterval(() => {
    if (state.view === 'weather' && state.current) {
      el.localTime.textContent = formatLocalTime(state.current.data.timezone);
    }
  }, 60000);
})();
