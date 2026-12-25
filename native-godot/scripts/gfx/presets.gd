extends RefCounted
## What each of the three graphics presets draws. Nothing here needs anything else, so Settings may read it while the
## game is still starting.

const ALL := {
	"performance": {"most": 0.85, "least": 0.6, "msaa": Viewport.MSAA_2X, "shadow": 2048, "filter": RenderingServer.SHADOW_QUALITY_SOFT_VERY_LOW, "far": 60.0, "splits": DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS, "ssao": false, "volumetric": false, "lod": 2.0, "aniso": Viewport.ANISOTROPY_4X},
	"balanced": {"most": 1.0, "least": 0.7, "msaa": Viewport.MSAA_2X, "shadow": 4096, "filter": RenderingServer.SHADOW_QUALITY_SOFT_LOW, "far": 90.0, "splits": DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS, "ssao": true, "volumetric": false, "lod": 1.0, "aniso": Viewport.ANISOTROPY_8X},
	"quality": {"most": 1.0, "least": 0.85, "msaa": Viewport.MSAA_4X, "shadow": 4096, "filter": RenderingServer.SHADOW_QUALITY_SOFT_MEDIUM, "far": 130.0, "splits": DirectionalLight3D.SHADOW_PARALLEL_4_SPLITS, "ssao": true, "volumetric": true, "lod": 1.0, "aniso": Viewport.ANISOTROPY_16X},
}
