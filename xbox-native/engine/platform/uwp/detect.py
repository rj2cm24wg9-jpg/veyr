"""Godot as a library inside an Xbox app (UWP app container). See xbox-native/README.md."""

import os
from typing import TYPE_CHECKING

from methods import print_error

if TYPE_CHECKING:
    from misc.utility.scons_hints import *

STACK_SIZE = 8388608


def get_name():
    return "UWP"


def can_build():
    return os.name == "nt"


def get_tools(env: "SConsEnvironment"):
    from SCons.Tool.MSCommon import msvc_exists

    if not msvc_exists():
        print_error("The uwp platform needs Visual Studio with the C++ tools for Universal Windows apps.")
        raise SystemExit(255)
    env["TARGET_ARCH"] = "amd64"
    env["MSVC_UWP_APP"] = "1"  # The C++ runtime of store apps (vcruntime140_app.dll and friends).
    if env.get("mssdk_version"):
        env["MSVC_SDK_VERSION"] = env["mssdk_version"]
    if env.get("msvc_version"):
        env["MSVC_VERSION"] = env["msvc_version"]
    return ["msvc", "mslink", "mslib"]


def get_opts():
    from SCons.Variables import BoolVariable

    deps_folder = os.path.join(os.getenv("LOCALAPPDATA", ""), "Godot", "build_deps")
    return [
        ("msvc_version", "MSVC version to use. Handled by SCons if left out.", ""),
        ("mssdk_version", "Windows SDK version to use.", ""),
        ("mesa_libs", "Path to the Mesa/NIR static libraries", os.path.join(deps_folder, "mesa")),
        ("angle_libs", "Path to the ANGLE static libraries (see angle.py)", os.path.join(deps_folder, "angle")),
        # Read by the shared Direct3D 12 build rules; neither exists on a console.
        ("agility_sdk_path", "", ""),
        BoolVariable("agility_sdk_multiarch", "", False),
        BoolVariable("use_pix", "", False),
        BoolVariable("use_llvm", "", False),
    ]


def get_doc_classes():
    return []


def get_flags():
    return {
        "arch": "x86_64",
        "d3d12": True,
        "xaudio2": True,
        "vulkan": False,
        "opengl3": True,  # By ANGLE, for consoles without shader model 6.
        "angle": True,
        "sdl": False,
        "accesskit": False,
        "builtin_pcre2_with_jit": False,  # An app container may not make code at run time.
        "module_mono_enabled": False,
        "module_openxr_enabled": False,
        "module_camera_enabled": False,
        "module_upnp_enabled": False,
        "supported": ["d3d12", "xaudio2"],
    }


def configure(env: "SConsEnvironment"):
    if env["arch"] != "x86_64":
        print_error("The Xbox is x86_64 only.")
        raise SystemExit(255)
    env.msvc = True
    env.Prepend(CPPPATH=["#platform/uwp"])
    env.AppendUnique(CCFLAGS=["/MD", "/fp:strict", "/Gd", "/GR", "/nologo", "/utf-8", "/bigobj"])
    env.AppendUnique(
        CPPDEFINES=[
            "WINDOWS_ENABLED",
            "UWP_ENABLED",
            "D3D12_ENABLED",
            "GLES3_ENABLED",
            "ANGLE_ENABLED",
            "EGL_STATIC",
            ("GLAD_PLATFORM_UWP", "1"),
            "TYPED_METHOD_BIND",
            "WIN32",
            "_WIN64",
            "NOMINMAX",
            ("WINVER", "0x0A00"),
            ("_WIN32_WINNT", "0x0A00"),
            # The headers show everything; the linker then refuses what an app container does not have.
            ("WINAPI_FAMILY", "100"),
        ]
    )

    mesa = env["mesa_libs"]
    if os.path.exists(mesa + "-x86_64-msvc"):
        mesa += "-x86_64-msvc"
    if not os.path.exists(mesa):
        print_error("Mesa is missing: run python misc/scripts/install_d3d12_sdk_windows.py")
        raise SystemExit(255)
    env.Append(LIBPATH=[mesa + "/bin"])

    if not os.path.exists(env["angle_libs"]):
        print_error("ANGLE is missing: run python xbox-native/engine/angle.py")
        raise SystemExit(255)
    env.Prepend(CPPPATH=["#thirdparty/angle/include"])
    env.Append(LIBPATH=[env["angle_libs"]])

    env.Append(
        LINKFLAGS=[
            "/APPCONTAINER",
            "/SUBSYSTEM:WINDOWS",
            "/DYNAMICBASE",
            "/NXCOMPAT",
            "/INCREMENTAL:NO",
            "/MAP",  # Turns the addresses of a crash report into names.
            "/STACK:" + str(STACK_SIZE),
        ]
    )
    # WindowsApp.lib is all of Windows that an app container may use. Anything else must not slip in by itself.
    for lib in ["libcmt", "libcpmt", "libucrt", "libvcruntime", "kernel32", "user32", "gdi32", "advapi32", "shell32",
                "ole32", "oleaut32", "uuid", "ws2_32", "version"]:
        env.Append(LINKFLAGS=["/NODEFAULTLIB:" + lib + ".lib"])
    libs = ["WindowsApp", "d3d12", "dxgi", "dxguid", "uuid", "libNIR.windows.x86_64"]
    libs += ["libEGL", "libGLESv2", "ANGLE", "d3d11", "d3dcompiler"]
    env.Append(LINKFLAGS=[lib + env["LIBSUFFIX"] for lib in libs])

    if env["lto"] == "auto":
        env["lto"] = "none"
    elif env["lto"] == "full":
        env.AppendUnique(CCFLAGS=["/GL"])
        env.AppendUnique(LINKFLAGS=["/LTCG"])
        env.AppendUnique(ARFLAGS=["/LTCG"])
