package com.workbench.infra.sys;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface SysUserJpa extends JpaRepository<SysUserEntity, Long> {
    Optional<SysUserEntity> findByUserNameAndDelFlag(String userName, String delFlag);

    @Query("""
        select u from SysUserEntity u
        where u.delFlag = '0'
          and (:userName is null or :userName = '' or lower(u.userName) like lower(concat('%', cast(:userName as string), '%')))
          and (:status is null or :status = '' or u.status = :status)
        order by u.userId asc
        """)
    Page<SysUserEntity> search(@Param("userName") String userName,
                               @Param("status") String status,
                               Pageable pageable);

    boolean existsByUserNameAndDelFlag(String userName, String delFlag);
}
