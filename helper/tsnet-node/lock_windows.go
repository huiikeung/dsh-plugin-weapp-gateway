//go:build windows

package main

import (
	"fmt"
	"hash/fnv"
	"os"
	"path/filepath"
	"sync"
	"syscall"
	"unsafe"
)

// Windows 单实例用命名互斥体（CreateMutexW）实现。
//
// 之前用 PID 文件 + os.Process.Signal(nil) 探测存活，这在 Windows 上是错的：
// Go 的 Windows 实现对非 Kill 信号一律返回 EWINDOWS，于是「进程还活着」被误判成
// 「已退出」，代码删掉锁文件继续启动。结果同一个 state-dir 会并存多个 helper，
// 它们共用一份 tailscaled.state（同一个 node key）连 control plane，Tailscale
// 控制台就报 Duplicate node key。
//
// 互斥体由内核持有：进程正常退出、崩溃或被任务管理器强杀时都会自动释放，
// 不会留下需要靠 PID 猜测的死锁文件。
var (
	modkernel32        = syscall.NewLazyDLL("kernel32.dll")
	procCreateMutexW   = modkernel32.NewProc("CreateMutexW")
	procReleaseMutex   = modkernel32.NewProc("ReleaseMutex")
	procCloseHandleWin = modkernel32.NewProc("CloseHandle")
)

const errorAlreadyExists = syscall.Errno(183)

func hashKey(text string) string {
	h := fnv.New32a()
	_, _ = h.Write([]byte(text))
	return fmt.Sprintf("%08x", h.Sum32())
}

// acquireInstanceLock（Windows）：命名互斥体 + 诊断用 PID 文件。
func acquireInstanceLock(stateDir string) (func(), error) {
	abs, err := filepath.Abs(stateDir)
	if err != nil {
		abs = stateDir
	}
	name := "Local\\dsh-tailscale-node-" + hashKey(abs)
	ptr, err := syscall.UTF16PtrFromString(name)
	if err != nil {
		return nil, err
	}
	handle, _, lastErr := procCreateMutexW.Call(0, 0, uintptr(unsafe.Pointer(ptr)))
	if handle == 0 {
		return nil, fmt.Errorf("create instance mutex: %v", lastErr)
	}
	if lastErr == errorAlreadyExists {
		procCloseHandleWin.Call(handle)
		return nil, fmt.Errorf("another dsh-tailscale-node is already running for %s", stateDir)
	}
	// 锁判定只用互斥体；下面的 PID 文件是给人/上层排查用的，丢了也不影响单实例。
	lockPath := filepath.Join(stateDir, "helper.lock")
	_ = os.WriteFile(lockPath, []byte(fmt.Sprintf("%d\n", os.Getpid())), 0o600)
	var once sync.Once
	return func() {
		once.Do(func() {
			procReleaseMutex.Call(handle)
			procCloseHandleWin.Call(handle)
			_ = os.Remove(lockPath)
		})
	}, nil
}

