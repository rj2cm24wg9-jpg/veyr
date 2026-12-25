#pragma once

// Plain C++, so that tests/run.sh can try it anywhere.

// Whether the engine may use Direct3D 12's enhanced barriers. Without them it uses the older resource states.
//
// Not on a console yet: in an app a Series X is said not to offer them, and nobody has seen them work there. On Windows Server 2025
// the game plays with them. Make this true only after a start on a console with --try-enhanced-barriers.
inline constexpr bool ENHANCED_BARRIERS_PROVEN = false;

// p_offered: what OPTIONS12 says. p_device_10: whether there is an ID3D12Device10, which makes every resource when they are used.
inline constexpr bool use_enhanced_barriers(bool p_offered, bool p_device_10, bool p_proven) {
	return p_offered && p_device_10 && p_proven;
}
