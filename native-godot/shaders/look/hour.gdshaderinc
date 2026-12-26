// The sky's numbers for this moment, set by scripts/world/painted_dusk.gd. They are global so that a change of them does not
// make the engine draw the light of the sky again: that happens only when the painter gives the sky's own material new colours.
// Directions and places are on the browser game's map, which is this one turned half round.
global uniform vec4 hour_sun; // where it stands; how much of a night it is
global uniform vec4 hour_air; // what clear air scatters; the sun's strength
global uniform vec4 hour_mist; // what haze scatters; how far forward
global uniform vec4 hour_lens; // how far the sky is dimmed; exposure; what a low sun does; the grey deck's cover
global uniform vec4 hour_dusk; // the painted dusk's cover, warmth; 1 at dawn; cloud
global uniform vec4 hour_moon; // moon, stars, phase; the glow round a lamp
global uniform vec4 hour_disc; // the painted sun: radius, copper, seen, glow
global uniform vec4 hour_sun_at; // where it is painted
global uniform vec4 hour_haze; // the colour of the far air; 1 while the village keeps its morning's order of lamps
global uniform vec4 hour_glow; // the far air's colour looking into the sun, and how much of it shows
global uniform vec4 hour_thick; // how thick the haze is; how much sooner it takes blue light than red; how far land is drawn
global uniform vec4 hour_drift; // the clouds' way over us, in tiles; seconds for wisps and deck
global uniform vec4 hour_cloud; // where cloud begins and is thickest in the noise; how much shows; the rim's light
global uniform vec4 hour_lit; // a cloud's light side and its base, as they look on the screen
global uniform vec4 hour_shade;
global uniform vec4 hour_deck; // the grey deck, how much of its colour the far air has; and the low sun under it
global uniform vec4 hour_deck_glow;

// How far the lamps of the evening are lit, 0 by day to 1.
float lamp_level() {
	return clamp((hour_moon.w - 0.15) / 1.1, 0.0, 1.0);
}

// Every home has its turn in the evening, the noticeboard's lantern first (0). In the morning they go out the other way about.
float lit_turn(float turn) {
	return turn == 0.0 ? turn : mix(turn, 0.25 + 0.75 * turn, hour_haze.w);
}

// How far the lamp of a home with this turn is lit.
float home_lit(float turn, float lamps) {
	float due = 0.02 + lit_turn(turn) * 0.9;
	return smoothstep(due, due + 0.06, lamps);
}

// The colour of the far air. Under cloud it goes toward the cloud above it: a dark sky lights no pale mist.
vec3 far_air() {
	return mix(hour_haze.rgb, hour_deck.rgb, hour_deck.w);
}

// The air before what is seen, for FOG (engine/shading.ts there): thicker below the eye and thinner above it, cool before it
// fades, and bright round a low sun. `ray` leads from the eye to the place, on our own map. The engine's own haze knows
// nothing of height and lies over the crowns of trees as thick as over the road.
vec4 air(vec3 ray) {
	float far = length(ray);
	float thick = hour_thick.x * far * mix(0.62, 1.45, exp(-max(0.0, ray.y * 0.5 + 4.0) * 0.16));
	vec3 lost = 1.0 - exp(-thick * thick * (1.0 + hour_thick.y * vec3(-0.12, 0.0, 0.18)));
	// where a preset draws no more land there is nothing but air
	lost = mix(lost, vec3(1.0), smoothstep(0.75, 0.97, far / hour_thick.z));
	float mu = max(0.0, dot(ray, vec3(-hour_sun.x, hour_sun.y, -hour_sun.z)) / max(far, 0.001));
	mu *= mu;
	vec3 colour = mix(far_air(), hour_glow.rgb, hour_glow.w * (0.25 * mu + 0.75 * mu * mu * mu * mu));
	return vec4(colour * lost / max(lost.g, 0.00001), lost.g);
}

const float CLOUD_REACH = 0.24652174; // height of the clouds, 540 m, in tiles of 2300 m, and a little over

// Undoes the tone curve, so that a colour reaches the screen as it was chosen whatever the lens does.
vec3 untone(vec3 d, float most) {
	d = clamp(d, vec3(0.0), vec3(most));
	vec3 a = 1.0 - 0.983729 * d;
	vec3 b = 0.0245786 - 0.4329510 * d;
	vec3 c = -(0.000090537 + 0.238081 * d);
	return (-b + sqrt(b * b - 4.0 * a * c)) / (2.0 * a) * 0.6 / max(hour_lens.y, 0.2);
}
