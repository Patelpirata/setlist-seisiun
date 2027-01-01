//go:build unix

package main

import (
	"fmt"
	"os"
	"strconv"
	"strings"
	"syscall"
)

// runAs gives up root and becomes the command that follows: songbook run-as 1000:1000 ./songbook serve
func runAs(args []string) error {
	if len(args) < 2 {
		return fmt.Errorf("usage: run-as uid:gid command")
	}
	u, g, _ := strings.Cut(args[0], ":")
	uid, err1 := strconv.Atoi(u)
	gid, err2 := strconv.Atoi(g)
	if err1 != nil || err2 != nil {
		return fmt.Errorf("PUID and PGID must be numbers, not %q", args[0])
	}
	if os.Getuid() == 0 {
		if err := syscall.Setgroups([]int{gid}); err != nil {
			return err
		}
		if err := syscall.Setgid(gid); err != nil {
			return err
		}
		if err := syscall.Setuid(uid); err != nil {
			return err
		}
	}
	return syscall.Exec(args[1], args[1:], os.Environ())
}
